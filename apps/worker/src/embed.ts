import { documentForEmbedding, isOverloadError, toPgVector, type Embedder } from "@kora/ai";
import type { AdminClient } from "./process";

/** Cuántos fragmentos se leen y se mandan a Gemini por vuelta. */
const PAGE_SIZE = 40;

/**
 * Completa los embeddings que faltan en material_chunks, para poder hacer consultas.
 * Con subjectId, solo los de esa materia (los pide la web al abrir o usar una consulta).
 * Corta al llegar a `deadline` o a `maxChunks`; lo que queda se completa en la próxima vuelta.
 * Si Gemini se queda sin cuota (429), corta sin error: no tiene sentido insistir.
 */
export async function embedPendingChunks(
  db: AdminClient,
  embedder: Embedder,
  opts: { subjectId?: string; deadline?: number; maxChunks?: number; log?: Pick<Console, "log" | "error"> } = {},
): Promise<{ embedded: number; stoppedBy?: "quota" | "deadline" | "limit" }> {
  const log = opts.log ?? console;
  const deadline = opts.deadline ?? Infinity;
  const maxChunks = opts.maxChunks ?? Infinity;
  let embedded = 0;
  let afterId = 0;

  while (true) {
    if (Date.now() >= deadline) return { embedded, stoppedBy: "deadline" };
    if (embedded >= maxChunks) return { embedded, stoppedBy: "limit" };

    let query = db
      .from("material_chunks")
      .select("id, content, materials(title)")
      .is("embedding", null)
      .gt("id", afterId)
      .order("id")
      .limit(Math.min(PAGE_SIZE, maxChunks - embedded));
    if (opts.subjectId) query = query.eq("subject_id", opts.subjectId);
    const { data: rows, error } = await query;
    if (error) throw error;
    if (!rows.length) return { embedded };
    afterId = rows[rows.length - 1].id;

    let vectors: number[][];
    try {
      vectors = await embedder.embed(rows.map((r) => documentForEmbedding(r.materials?.title, r.content)));
    } catch (e) {
      if (isOverloadError(e)) {
        log.error(`Embeddings: Gemini sin cuota o saturado; sigo en la próxima vuelta (${(e as Error).message}).`);
        return { embedded, stoppedBy: "quota" };
      }
      throw e;
    }

    // Sin upsert: una fila a la vez, solo la columna embedding (y si alguien la completó antes, no pasa nada).
    await Promise.all(
      rows.map(async (r, i) => {
        const { error: upErr } = await db
          .from("material_chunks")
          .update({ embedding: toPgVector(vectors[i]) })
          .eq("id", r.id)
          .is("embedding", null);
        if (upErr) throw upErr;
      }),
    );
    embedded += rows.length;
  }
}
