"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requestT } from "@/i18n/request";
import { requireUser } from "@/lib/auth";

export type SourceContext = {
  materialId: string;
  materialTitle: string;
  topicId: string | null;
  pageCount: number | null;
  focusId: number;
  /** El fragmento citado con el anterior y el siguiente, para leerlo en contexto. */
  chunks: { id: number; page: number | null; content: string }[];
  hasPrev: boolean;
  hasNext: boolean;
  /** Link firmado al PDF (abre en la página citada), válido 1 hora. */
  pdfUrl: string | null;
};

/** Fragmento citado en contexto. Usa el cliente de la persona: RLS decide qué puede ver. */
export async function getSourceContext(chunkId: number): Promise<SourceContext | null> {
  if (!Number.isSafeInteger(chunkId)) return null;
  const { supabase } = await requireUser();
  const { data: chunk } = await supabase
    .from("material_chunks")
    .select("id, chunk_index, page, material_id, materials(title, topic_id, page_count, storage_path)")
    .eq("id", chunkId)
    .maybeSingle();
  if (!chunk?.materials) return null;

  const [{ data: around }, signed] = await Promise.all([
    supabase
      .from("material_chunks")
      .select("id, chunk_index, page, content")
      .eq("material_id", chunk.material_id)
      .gte("chunk_index", chunk.chunk_index - 1)
      .lte("chunk_index", chunk.chunk_index + 1)
      .order("chunk_index"),
    chunk.materials.storage_path
      ? supabase.storage.from("materials").createSignedUrl(chunk.materials.storage_path, 3600)
      : Promise.resolve({ data: null }),
  ]);
  const rows = around ?? [];
  const { count } = await supabase
    .from("material_chunks")
    .select("id", { count: "exact", head: true })
    .eq("material_id", chunk.material_id);

  return {
    materialId: chunk.material_id,
    materialTitle: chunk.materials.title,
    topicId: chunk.materials.topic_id,
    pageCount: chunk.materials.page_count,
    focusId: chunk.id,
    chunks: rows.map((r) => ({ id: r.id, page: r.page, content: r.content })),
    hasPrev: chunk.chunk_index > 0,
    hasNext: chunk.chunk_index + 1 < (count ?? 0),
    pdfUrl: signed.data?.signedUrl ? `${signed.data.signedUrl}#page=${chunk.page ?? 1}` : null,
  };
}

/** Fragmento vecino (para "anterior" y "siguiente" en el panel de fuentes). */
export async function getNeighborChunk(chunkId: number, direction: -1 | 1): Promise<number | null> {
  const { supabase } = await requireUser();
  const { data: chunk } = await supabase.from("material_chunks").select("material_id, chunk_index").eq("id", chunkId).maybeSingle();
  if (!chunk) return null;
  const { data } = await supabase
    .from("material_chunks")
    .select("id")
    .eq("material_id", chunk.material_id)
    .eq("chunk_index", chunk.chunk_index + direction)
    .maybeSingle();
  return data?.id ?? null;
}

export async function deleteConversation(id: string, goTo?: string) {
  const { supabase } = await requireUser();
  await supabase.from("conversations").delete().eq("id", id).eq("kind", "ai_tutor");
  if (goTo) redirect(goTo);
  refresh();
}

export async function renameConversation(id: string, title: string): Promise<{ error?: string }> {
  const clean = title.trim().slice(0, 120);
  const t = await requestT();
  if (!clean) return { error: t.consultas.errors.renameEmpty };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("conversations").update({ title: clean }).eq("id", id);
  if (error) return { error: t.consultas.errors.renameFailed };
  refresh();
  return {};
}
