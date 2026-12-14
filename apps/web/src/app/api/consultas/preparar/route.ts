import { geminiEmbedder } from "@kora/ai";
import { embedPendingChunks } from "@kora/worker/embed";
import { after, NextResponse } from "next/server";
import { requestT } from "@/i18n/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Readiness } from "@/lib/tutor-types";

export const maxDuration = 300;

/**
 * Estado de la materia para consultar: qué PDFs ya están listos. Si hay fragmentos
 * sin embedding, los completa en segundo plano. La pantalla de consultas lo llama al abrir
 * y cada tanto mientras falte algo.
 */
export async function POST(request: Request) {
  const [supabase, t] = await Promise.all([createClient(), requestT()]);
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return NextResponse.json({ error: t.consultas.errors.signIn }, { status: 401 });

  const { subjectId, kick } = (await request.json().catch(() => ({}))) as { subjectId?: string; kick?: boolean };
  if (!subjectId) return NextResponse.json({ error: t.consultas.errors.missingSubject }, { status: 400 });

  const { data, error } = await supabase.rpc("subject_chat_readiness", { p_subject: subjectId });
  if (error) return NextResponse.json({ error: t.consultas.errors.readSubject }, { status: 400 });
  const readiness: Readiness[] = data.map((r) => ({
    materialId: r.material_id,
    title: r.title,
    topicId: r.topic_id,
    status: r.status,
    chunks: r.chunks,
    embedded: r.embedded,
  }));

  const admin = createAdminClient();
  const pending = readiness.some((r) => r.chunks > r.embedded);
  // kick: solo al abrir la pantalla (no en cada sondeo), para no repetir el mismo trabajo en paralelo.
  if (kick && pending && admin && process.env.GEMINI_API_KEY) {
    after(async () => {
      try {
        await embedPendingChunks(admin, geminiEmbedder(), { subjectId, deadline: Date.now() + 240_000 });
      } catch (e) {
        console.error("Embeddings de la materia:", e);
      }
    });
  }
  return NextResponse.json({ readiness, enabled: Boolean(admin && process.env.GEMINI_API_KEY) });
}
