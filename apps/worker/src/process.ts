import {
  SummaryError,
  chunkPages,
  extractPdf,
  sha256Hex,
  summarizePages,
  organizeSubject,
  summarizePdfDocument,
  summaryPromptVersion,
  summaryToMarkdown,
  type SummaryLanguage,
  type SummaryProvider,
  type PlanLink,
  type PlanSource,
  type StudyPlanResult,
  type SummaryResult,
} from "@kora/ai";
import { processStudyPlan } from "./study-plan";
import type { Database, Json } from "@kora/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminClient = SupabaseClient<Database>;

/** Límites de la primera versión (ver doc de diseño). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_PAGES = 600;

export interface Summarizer {
  /** language: idioma pedido por el usuario; undefined = el mismo idioma del documento. */
  pages(pages: string[], title: string, language?: SummaryLanguage): Promise<SummaryResult>;
  scannedPdf(bytes: Uint8Array, title: string, language?: SummaryLanguage): Promise<SummaryResult>;
  /** Organiza todas las fuentes de una materia (módulos, ejercicios, fechas). */
  organize?(subject: string, sources: PlanSource[], links: PlanLink[], language?: SummaryLanguage): Promise<StudyPlanResult>;
}

export function providerSummarizer(provider: SummaryProvider): Summarizer {
  return {
    pages: (pages, title, language) => summarizePages(pages, { provider, title, language }),
    scannedPdf: (bytes, title, language) => summarizePdfDocument(bytes, { provider, title, language }),
    organize: (subject, sources, links, language) => organizeSubject(subject, sources, links, { provider, language }),
  };
}

const isLanguage = (v: unknown): v is SummaryLanguage => v === "en" || v === "es";

/**
 * Preferencias de idioma de quien pidió el resumen (profiles.summary_language y locale).
 * summary: idioma forzado del resumen (undefined = el del documento).
 * labels: idioma de los encabezados del Markdown.
 */
export async function languageFor(db: AdminClient, ownerId: string): Promise<{ summary?: SummaryLanguage; labels: SummaryLanguage }> {
  const { data, error } = await db.from("profiles").select("locale, summary_language").eq("id", ownerId).maybeSingle();
  if (error) throw error;
  const summary = isLanguage(data?.summary_language) ? data.summary_language : undefined;
  return { summary, labels: summary ?? (isLanguage(data?.locale) ? data.locale : "es") };
}

/** Error que no tiene sentido reintentar (archivo inválido, documento vacío, rechazo del modelo). */
export class PermanentError extends Error {}

export interface Job {
  job_id: number;
  ai_output_id: string;
  attempts: number;
}

/** Procesa un trabajo de la cola: deja el resumen guardado en ai_outputs o lanza un error. */
export async function processJob(db: AdminClient, job: Job, summarizer: Summarizer, model: string): Promise<void> {
  const { data: output, error: outErr } = await db
    .from("ai_outputs")
    .select("id, kind, subject_id, material_id, owner_id, status")
    .eq("id", job.ai_output_id)
    .single();
  if (outErr) throw outErr;
  if (output.kind === "study_plan") return processStudyPlan(db, output, summarizer);
  if (!output.material_id) throw new PermanentError("El resumen no tiene un material asociado.");
  if (output.status === "ready") return;

  await check(db.from("ai_outputs").update({ status: "processing", error: null }).eq("id", output.id));

  const { data: material, error: matErr } = await db
    .from("materials")
    .select("id, subject_id, kind, title, storage_path, status, sha256, size_bytes")
    .eq("id", output.material_id)
    .single();
  if (matErr) throw matErr;
  if (material.kind !== "pdf" || !material.storage_path) {
    throw new PermanentError("Por ahora solo se pueden resumir PDFs subidos.");
  }
  if (material.size_bytes && material.size_bytes > MAX_FILE_BYTES) {
    throw new PermanentError("El PDF supera los 50 MB.");
  }

  const { data: file, error: dlErr } = await db.storage.from("materials").download(material.storage_path);
  if (dlErr) throw dlErr;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_FILE_BYTES) throw new PermanentError("El PDF supera los 50 MB.");

  const sha256 = sha256Hex(bytes);
  if (material.sha256 !== sha256) {
    await check(db.from("materials").update({ sha256, size_bytes: bytes.byteLength }).eq("id", material.id));
  }

  const language = await languageFor(db, output.owner_id);
  const promptVersion = summaryPromptVersion(language.summary);

  // 1. Mismo archivo ya resumido con el mismo prompt (e idioma) y modelo: se reutiliza sin llamar a la API.
  const reused = await findReusableSummary(db, sha256, model, promptVersion, output.id);
  if (reused && (material.status === "ready" || (await copyChunks(db, reused.material_id, material.id, material.subject_id)))) {
    await check(
      db
        .from("ai_outputs")
        .update({
          content: reused.content,
          model: reused.model,
          prompt_version: promptVersion,
          input_tokens: 0,
          output_tokens: 0,
          cost_usd: 0,
          status: "ready",
          error: null,
        })
        .eq("id", output.id),
    );
    return;
  }

  // 2. Extracción de texto (y fragmentos para búsqueda y chat, la primera vez).
  let pdf;
  try {
    pdf = await extractPdf(bytes);
  } catch (e) {
    await markMaterialFailed(db, material.id, "No se pudo leer el PDF. ¿Está dañado o protegido con contraseña?");
    throw new PermanentError(`No se pudo leer el PDF: ${(e as Error).message}`);
  }
  if (pdf.totalPages > MAX_PAGES) {
    await markMaterialFailed(db, material.id, `El PDF tiene ${pdf.totalPages} páginas; el máximo es ${MAX_PAGES}.`);
    throw new PermanentError(`El PDF tiene ${pdf.totalPages} páginas; el máximo es ${MAX_PAGES}.`);
  }
  if (material.status !== "ready") {
    await saveChunks(db, material.id, material.subject_id, pdf.pages, pdf.totalPages);
  }

  // 3. Resumen.
  let result: SummaryResult;
  try {
    result = pdf.isScanned
      ? await summarizer.scannedPdf(bytes, material.title, language.summary)
      : await summarizer.pages(pdf.pages, material.title, language.summary);
  } catch (e) {
    if (e instanceof SummaryError) throw new PermanentError(e.message);
    throw e;
  }

  const content = {
    markdown: summaryToMarkdown(result.summary, language.labels),
    summary: result.summary,
    scanned: pdf.isScanned,
  } as unknown as NonNullable<Json>;

  await check(
    db
      .from("ai_outputs")
      .update({
        content,
        model: result.model,
        prompt_version: result.promptVersion,
        input_tokens: result.usage.input_tokens + (result.usage.cache_read_input_tokens ?? 0) + (result.usage.cache_creation_input_tokens ?? 0),
        output_tokens: result.usage.output_tokens,
        cost_usd: result.costUsd,
        status: "ready",
        error: null,
      })
      .eq("id", output.id),
  );
}

async function findReusableSummary(db: AdminClient, sha256: string, model: string, promptVersion: string, exceptId: string) {
  const { data: same, error } = await db.from("materials").select("id").eq("sha256", sha256);
  if (error) throw error;
  const ids = same.map((m) => m.id);
  if (ids.length === 0) return null;
  const { data, error: e2 } = await db
    .from("ai_outputs")
    .select("content, model, material_id")
    .in("material_id", ids)
    .eq("kind", "summary")
    .eq("status", "ready")
    .eq("prompt_version", promptVersion)
    .eq("model", model)
    .neq("id", exceptId)
    .limit(1);
  if (e2) throw e2;
  return data[0] ?? null;
}

/** paged = false (Word): los bloques no son páginas, así que los fragmentos no citan página. */
export async function saveChunks(
  db: AdminClient,
  materialId: string,
  subjectId: string,
  pages: string[],
  totalPages: number,
  paged = true,
) {
  await check(
    db.from("materials").update({ status: "processing", error: null, page_count: paged ? totalPages : null }).eq("id", materialId),
  );
  await check(db.from("material_chunks").delete().eq("material_id", materialId));
  const chunks = chunkPages(pages).map((c) => ({
    material_id: materialId,
    subject_id: subjectId,
    chunk_index: c.index,
    content: c.content,
    page: paged ? c.page : null,
    token_count: c.tokenCount,
  }));
  for (let i = 0; i < chunks.length; i += 500) {
    await check(db.from("material_chunks").insert(chunks.slice(i, i + 500)));
  }
  await check(db.from("materials").update({ status: "ready" }).eq("id", materialId));
}

/**
 * Mismo archivo ya procesado en otro material: copia sus fragmentos (con embeddings)
 * para poder consultarlo sin volver a leer el PDF. Devuelve false si no había nada para copiar.
 */
async function copyChunks(db: AdminClient, fromMaterial: string | null, toMaterial: string, subjectId: string): Promise<boolean> {
  if (!fromMaterial) return false;
  const { data: rows, error } = await db
    .from("material_chunks")
    .select("chunk_index, content, page, start_seconds, token_count, embedding")
    .eq("material_id", fromMaterial)
    .order("chunk_index");
  if (error) throw error;
  if (!rows.length) return false;
  await check(db.from("material_chunks").delete().eq("material_id", toMaterial));
  const copies = rows.map((r) => ({ ...r, material_id: toMaterial, subject_id: subjectId }));
  for (let i = 0; i < copies.length; i += 200) {
    await check(db.from("material_chunks").insert(copies.slice(i, i + 200)));
  }
  const { data: source } = await db.from("materials").select("page_count").eq("id", fromMaterial).maybeSingle();
  await check(
    db.from("materials").update({ status: "ready", error: null, page_count: source?.page_count ?? null }).eq("id", toMaterial),
  );
  return true;
}

export async function markMaterialFailed(db: AdminClient, materialId: string, message: string) {
  await check(db.from("materials").update({ status: "failed", error: message }).eq("id", materialId));
}

export async function check(q: PromiseLike<{ error: unknown }>) {
  const { error } = await q;
  if (error) throw error;
}
