import "server-only";

import type { Database } from "@kora/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dictionary } from "@/i18n/dictionaries";
import type { ChatMessage, MessageMeta, Readiness } from "./tutor-types";

type Db = SupabaseClient<Database>;

export type Suggestion = { question: string; topicTitle: string; topicId: string | null };

/** ¿Están configuradas las claves para responder consultas? */
export function tutorEnabled(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY && process.env.GEMINI_API_KEY);
}

export async function loadReadiness(supabase: Db, subjectId: string): Promise<Readiness[]> {
  const { data } = await supabase.rpc("subject_chat_readiness", { p_subject: subjectId });
  return (data ?? []).map((r) => ({
    materialId: r.material_id,
    title: r.title,
    topicId: r.topic_id,
    status: r.status,
    chunks: r.chunks,
    embedded: r.embedded,
  }));
}

/**
 * Preguntas sugeridas para empezar: salen de las "preguntas de repaso" de los resúmenes
 * ya hechos (sin gastar IA), mezcladas entre temas. Siempre suma un pedido de práctica.
 */
export async function loadSuggestions(supabase: Db, subjectId: string, topicId: string | null, t: Dictionary): Promise<Suggestion[]> {
  let query = supabase
    .from("ai_outputs")
    .select("content, materials!inner(topic_id, topics(title))")
    .eq("subject_id", subjectId)
    .eq("kind", "summary")
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(12);
  if (topicId) query = query.eq("materials.topic_id", topicId);
  const { data } = await query;

  const pools = (data ?? []).map((o) => {
    const content = o.content as { summary?: { preguntas_repaso?: unknown } } | null;
    const questions = Array.isArray(content?.summary?.preguntas_repaso) ? (content.summary.preguntas_repaso as unknown[]) : [];
    return {
      topicId: o.materials?.topic_id ?? null,
      topicTitle: o.materials?.topics?.title ?? "",
      questions: questions.filter((q): q is string => typeof q === "string" && q.length > 8 && q.length < 140),
    };
  });

  // Una por resumen, por turnos, hasta 3.
  const picked: Suggestion[] = [];
  for (let round = 0; picked.length < 3 && pools.some((p) => p.questions.length > round); round++) {
    for (const p of pools) {
      if (picked.length >= 3) break;
      const q = p.questions[round];
      if (q && !picked.some((s) => s.question === q)) picked.push({ question: q, topicTitle: p.topicTitle, topicId: p.topicId });
    }
  }
  const practiceTopic = picked[0]?.topicTitle;
  picked.push({
    question: practiceTopic ? t.consultas.practiceAbout(practiceTopic) : t.consultas.practiceGeneric,
    topicTitle: t.consultas.practiceLabel,
    topicId: null,
  });
  return picked;
}

export async function loadMessages(supabase: Db, conversationId: string): Promise<ChatMessage[]> {
  const { data } = await supabase
    .from("messages")
    .select("id, role, body, citations, created_at")
    .eq("conversation_id", conversationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  return (data ?? [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      body: m.body,
      meta: m.role === "assistant" ? ((m.citations as MessageMeta | null) ?? null) : null,
      createdAt: m.created_at,
    }));
}

export async function loadTopics(supabase: Db, subjectId: string) {
  const { data } = await supabase
    .from("topics")
    .select("id, title")
    .eq("subject_id", subjectId)
    .order("created_at", { ascending: true });
  return data ?? [];
}
