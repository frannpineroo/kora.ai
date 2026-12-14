import {
  NOT_FOUND_MARKER,
  TUTOR_PROMPT_VERSION,
  citedSourceNumbers,
  geminiEmbedder,
  queryForEmbedding,
  splitNotFound,
  streamTutorAnswer,
  toPgVector,
  type TutorMode,
  type TutorSource,
  type TutorTurn,
} from "@kora/ai";
import type { Json } from "@kora/supabase";
import { embedPendingChunks } from "@kora/worker/embed";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ChatMessage, CitationSource, MessageMeta, TutorStreamEvent } from "@/lib/tutor-types";

// Vercel Hobby: hasta 300 s por función.
export const maxDuration = 120;

const MAX_QUESTION_CHARS = 2000;
/** Preguntas por hora y por persona: el plan gratis de Gemini tiene cuota limitada para todos. */
const MAX_QUESTIONS_PER_HOUR = 60;
const SOURCES_PER_ANSWER = 8;
const QUOTE_CHARS = 700;

type Body = {
  conversationId?: string;
  subjectId?: string;
  topicId?: string | null;
  question?: string;
  mode?: TutorMode;
  /** Vuelve a responder la última pregunta (otro alcance, modo general o "responder de nuevo"). */
  regenerate?: boolean;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Responde una consulta sobre los apuntes de una materia.
 * Devuelve un stream de eventos JSON, uno por línea (ver TutorStreamEvent).
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Necesitás iniciar sesión." }, { status: 401 });

  const admin = createAdminClient();
  if (!admin || !process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "Las consultas todavía no están activadas en este servidor (faltan SUPABASE_SECRET_KEY o GEMINI_API_KEY)." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const regenerate = Boolean(body.regenerate && body.conversationId);
  let question = (body.question ?? "").trim();
  const mode: TutorMode = body.mode === "general" ? "general" : "notes";
  const topicId = body.topicId && uuid.test(body.topicId) ? body.topicId : null;
  if (!question && !regenerate) return NextResponse.json({ error: "Escribí una pregunta." }, { status: 400 });
  if (question.length > MAX_QUESTION_CHARS) {
    return NextResponse.json({ error: `La pregunta es muy larga (máximo ${MAX_QUESTION_CHARS} caracteres).` }, { status: 400 });
  }

  // Conversación existente (RLS: solo las propias) o una nueva en la materia.
  let conversation: { id: string; subject_id: string | null; title: string | null } | null = null;
  if (body.conversationId) {
    if (!uuid.test(body.conversationId)) return NextResponse.json({ error: "Consulta inválida." }, { status: 400 });
    const { data } = await supabase
      .from("conversations")
      .select("id, subject_id, title")
      .eq("id", body.conversationId)
      .eq("kind", "ai_tutor")
      .maybeSingle();
    if (!data?.subject_id) return NextResponse.json({ error: "No encontré esa consulta." }, { status: 404 });
    conversation = data;
  }
  const subjectId = conversation?.subject_id ?? body.subjectId;
  if (!subjectId || !uuid.test(subjectId)) return NextResponse.json({ error: "Elegí una materia." }, { status: 400 });

  const [{ data: subject }, { data: topic }, { count: recent }] = await Promise.all([
    supabase.from("subjects").select("id, name").eq("id", subjectId).maybeSingle(),
    topicId
      ? supabase.from("topics").select("id, title").eq("id", topicId).eq("subject_id", subjectId).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_id", userId)
      .gte("created_at", new Date(Date.now() - 3600_000).toISOString()),
  ]);
  if (!subject) return NextResponse.json({ error: "No encontré esa materia." }, { status: 404 });
  if ((recent ?? 0) >= MAX_QUESTIONS_PER_HOUR) {
    return NextResponse.json(
      { error: "Hiciste muchas preguntas en la última hora. Esperá unos minutos y seguí." },
      { status: 429 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: TutorStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          // La persona cerró la pestaña o tocó "Detener": se sigue para guardar lo escrito.
        }
      };
      try {
        await answer(send);
      } catch (e) {
        console.error("Consulta con IA falló:", e);
        send({ type: "error", message: friendlyError(e) });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  async function answer(send: (e: TutorStreamEvent) => void) {
    // 1. Conversación y pregunta (con el cliente de la persona: respeta RLS).
    if (!conversation) {
      const title = question.length > 80 ? `${question.slice(0, 77).trimEnd()}…` : question;
      const { data, error } = await supabase
        .from("conversations")
        .insert({ kind: "ai_tutor", subject_id: subjectId, title, created_by: userId })
        .select("id, subject_id, title")
        .single();
      if (error) throw error;
      conversation = data;
      send({ type: "conversation", id: data.id, title });
    }
    const conversationId = conversation.id;

    const { data: previous } = await supabase
      .from("messages")
      .select("id, role, body")
      .eq("conversation_id", conversationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(10);
    let turns = (previous ?? []).reverse().filter((m) => m.role === "user" || m.role === "assistant");

    if (regenerate) {
      // La última pregunta se responde de nuevo: la respuesta anterior queda borrada (deleted_at).
      const lastUser = turns.findLastIndex((m) => m.role === "user");
      if (lastUser < 0) throw new Error("No hay ninguna pregunta para responder de nuevo.");
      question = turns[lastUser].body;
      const replaced = turns.slice(lastUser + 1).map((m) => m.id);
      if (replaced.length) {
        await admin!.from("messages").update({ deleted_at: new Date().toISOString() }).in("id", replaced);
      }
      turns = turns.slice(0, lastUser);
    } else {
      const { data: userMsg, error: msgErr } = await supabase
        .from("messages")
        .insert({ conversation_id: conversationId, sender_id: userId, role: "user", body: question })
        .select("id")
        .single();
      if (msgErr) throw msgErr;
      send({ type: "user_message", id: userMsg.id });
    }
    const history: TutorTurn[] = turns.slice(-8).map((m) => ({ role: m.role as "user" | "assistant", text: m.body }));

    // 2. Fragmentos sin embedding de esta materia (PDF recién subido): se completan ahora, con tope.
    const embedder = geminiEmbedder();
    const { count: pending } = await admin!
      .from("material_chunks")
      .select("id", { count: "exact", head: true })
      .eq("subject_id", subjectId!)
      .is("embedding", null);
    if (pending) {
      send({ type: "status", step: "reading", detail: `${pending}` });
      await embedPendingChunks(admin!, embedder, { subjectId, deadline: Date.now() + 25_000, maxChunks: 240 }).catch((e) =>
        console.error("Embeddings de la materia:", e),
      );
    }

    // 3. Búsqueda híbrida (significado + palabras). Si el embedding falla, queda la de palabras.
    send({ type: "status", step: "searching" });
    let queryVector: string | undefined;
    try {
      const historyHint = history.filter((t) => t.role === "user").slice(-1)[0]?.text;
      // Preguntas cortas de seguimiento ("¿y la otra?"): se busca con la pregunta anterior también.
      const searchText = question.length < 60 && historyHint ? `${historyHint}\n${question}` : question;
      [queryVector] = (await embedder.embed([queryForEmbedding(searchText)])).map(toPgVector);
    } catch (e) {
      console.error("Embedding de la pregunta:", e);
    }
    const { data: matches, error: matchErr } = await supabase.rpc("match_material_chunks", {
      p_subject: subjectId!,
      p_query: question,
      p_query_embedding: queryVector,
      p_topic: topicId ?? undefined,
      p_count: SOURCES_PER_ANSWER,
    });
    if (matchErr) throw matchErr;

    const sources: TutorSource[] = (matches ?? []).map((m, i) => ({
      n: i + 1,
      chunkId: m.id,
      materialId: m.material_id,
      materialTitle: m.material_title,
      topicId: m.topic_id,
      page: m.page,
      content: m.content,
    }));
    const citationSources: CitationSource[] = sources.map((s) => ({
      n: s.n,
      chunkId: s.chunkId,
      materialId: s.materialId,
      materialTitle: s.materialTitle,
      topicId: s.topicId,
      page: s.page,
      quote: s.content.length > QUOTE_CHARS ? `${s.content.slice(0, QUOTE_CHARS).trimEnd()}…` : s.content,
    }));
    send({ type: "sources", sources: citationSources, searched: sources.length });

    // 4. Respuesta.
    const scopeLabel = topic ? `el tema «${topic.title}»` : "toda la materia";
    let text = "";
    let notFound = false;
    let model: string | undefined;
    let stopped = false;

    if (!sources.length && mode === "notes") {
      notFound = true;
      text = `No encontré nada sobre esto en tus apuntes de ${topic ? `«${topic.title}»` : subject!.name}.`;
      send({ type: "not_found" });
      send({ type: "delta", text });
    } else {
      send({ type: "status", step: "writing" });
      // Se retiene el comienzo hasta saber si arranca con la marca de "no está en tus apuntes".
      let pendingStart = mode === "notes";
      let raw = "";
      try {
        for await (const ev of streamTutorAnswer(
          { subjectName: subject!.name, scopeLabel, question, sources, history, mode },
          { signal: request.signal },
        )) {
          if (ev.type === "model") {
            model = ev.model;
            continue;
          }
          raw += ev.text;
          if (pendingStart) {
            const head = raw.trimStart();
            if (head.length < NOT_FOUND_MARKER.length && NOT_FOUND_MARKER.startsWith(head)) continue;
            pendingStart = false;
            const split = splitNotFound(raw);
            notFound = split.notFound;
            if (notFound) send({ type: "not_found" });
            if (split.text) send({ type: "delta", text: split.text });
            continue;
          }
          send({ type: "delta", text: ev.text });
        }
      } catch (e) {
        if (!request.signal.aborted) throw e;
        stopped = true;
      }
      text = splitNotFound(raw).text.trim();
    }

    if (!text) {
      if (stopped) return;
      throw new Error("El modelo no devolvió texto.");
    }

    // 5. Se guardan solo las fuentes citadas, renumeradas como aparecen en el texto.
    const cited = citedSourceNumbers(text, sources.length);
    const meta: MessageMeta = {
      status: mode === "general" ? "general" : notFound ? "not_found" : "grounded",
      sources: citationSources.filter((s) => cited.includes(s.n)),
      topicId,
      model,
      ...(stopped ? { stopped: true } : {}),
    };
    const { data: saved, error: saveErr } = await admin!
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: null,
        role: "assistant",
        body: text,
        citations: { ...meta, promptVersion: TUTOR_PROMPT_VERSION } as unknown as Json,
      })
      .select("id, created_at")
      .single();
    if (saveErr) throw saveErr;

    const message: ChatMessage = { id: saved.id, role: "assistant", body: text, meta, createdAt: saved.created_at };
    if (!stopped) send({ type: "done", message });
  }

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return "Se agotó por un rato la cuota gratis de IA. Probá de nuevo en unos minutos.";
  }
  if (/\b50[0-4]\b|UNAVAILABLE|overloaded|high demand/i.test(msg)) {
    return "El servicio de IA está saturado en este momento. Probá de nuevo en un minuto.";
  }
  return "No pude responder esta vez. Probá de nuevo.";
}
