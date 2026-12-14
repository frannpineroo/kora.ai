import {
  extractDocx,
  extractPdf,
  sha256Hex,
  SummaryError,
  type ModuleContent,
  type PlanContent,
  type PlanLink,
  type PlanSource,
  type SourceRef,
  type StudyPlanResult,
} from "@kora/ai";
import type { Database, Json } from "@kora/supabase";
import {
  check,
  languageFor,
  markMaterialFailed,
  MAX_FILE_BYTES,
  MAX_PAGES,
  PermanentError,
  saveChunks,
  type AdminClient,
  type Summarizer,
} from "./process";

type ItemInsert = Database["public"]["Tables"]["subject_items"]["Insert"];

const SKIP = {
  tooBig: "Supera los 50 MB",
  tooManyPages: (n: number) => `Tiene ${n} páginas; el máximo es ${MAX_PAGES}`,
  scanned: "Es un PDF escaneado: todavía no se puede organizar",
  unreadable: "No se pudo leer el archivo",
  empty: "No tiene texto",
};

type Output = { id: string; subject_id: string; owner_id: string; status: string };

/** Lee todas las fuentes de la materia, pide el plan a la IA y lo guarda como módulos e ítems. */
export async function processStudyPlan(db: AdminClient, output: Output, summarizer: Summarizer): Promise<void> {
  if (output.status === "ready") return;
  if (!summarizer.organize) throw new PermanentError("Este worker no sabe organizar materias.");
  await check(db.from("ai_outputs").update({ status: "processing", error: null }).eq("id", output.id));

  const { data: subject, error: sErr } = await db.from("subjects").select("id, name").eq("id", output.subject_id).single();
  if (sErr) throw sErr;
  const { data: materials, error: mErr } = await db
    .from("materials")
    .select("id, kind, title, storage_path, external_url, status, sha256, size_bytes")
    .eq("subject_id", subject.id)
    .order("created_at", { ascending: true });
  if (mErr) throw mErr;

  const sources: PlanSource[] = [];
  const used: { id: string; paged: boolean }[] = [];
  const skipped: PlanContent["skipped"] = [];
  const links: PlanLink[] = materials
    .filter((m) => m.external_url)
    .map((m) => ({ title: m.title, url: m.external_url! }));

  for (const m of materials) {
    if (!m.storage_path || (m.kind !== "pdf" && m.kind !== "document")) continue;
    const skip = (reason: string) => skipped.push({ material_id: m.id, title: m.title, reason });
    if (m.size_bytes && m.size_bytes > MAX_FILE_BYTES) {
      skip(SKIP.tooBig);
      continue;
    }
    const { data: file, error: dlErr } = await db.storage.from("materials").download(m.storage_path);
    if (dlErr) throw dlErr;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = sha256Hex(bytes);
    if (m.sha256 !== sha256) {
      await check(db.from("materials").update({ sha256, size_bytes: bytes.byteLength }).eq("id", m.id));
    }

    if (m.kind === "pdf") {
      let pdf;
      try {
        pdf = await extractPdf(bytes);
      } catch {
        await markMaterialFailed(db, m.id, "No se pudo leer el PDF. ¿Está dañado o protegido con contraseña?");
        skip(SKIP.unreadable);
        continue;
      }
      if (pdf.totalPages > MAX_PAGES) {
        await markMaterialFailed(db, m.id, `El PDF tiene ${pdf.totalPages} páginas; el máximo es ${MAX_PAGES}.`);
        skip(SKIP.tooManyPages(pdf.totalPages));
        continue;
      }
      if (pdf.isScanned) {
        skip(SKIP.scanned);
        continue;
      }
      // Los fragmentos sirven también para las consultas con IA.
      if (m.status !== "ready") await saveChunks(db, m.id, subject.id, pdf.pages, pdf.totalPages);
      sources.push({ title: m.title, kind: "pdf", pages: pdf.pages, paged: true });
      used.push({ id: m.id, paged: true });
    } else {
      let blocks: string[];
      try {
        blocks = await extractDocx(bytes);
      } catch {
        await markMaterialFailed(db, m.id, "No se pudo leer el documento. ¿Es un .docx válido?");
        skip(SKIP.unreadable);
        continue;
      }
      if (!blocks.length) {
        skip(SKIP.empty);
        continue;
      }
      if (m.status !== "ready") await saveChunks(db, m.id, subject.id, blocks, blocks.length, false);
      sources.push({ title: m.title, kind: "document", pages: blocks, paged: false });
      used.push({ id: m.id, paged: false });
    }
  }

  if (sources.length === 0) {
    throw new PermanentError(
      skipped.length
        ? `Ninguna fuente se pudo leer (${skipped.map((s) => `${s.title}: ${s.reason.toLowerCase()}`).join("; ")}).`
        : "La materia no tiene PDFs ni documentos para organizar.",
    );
  }

  const language = await languageFor(db, output.owner_id);
  let result: StudyPlanResult;
  try {
    result = await summarizer.organize(subject.name, sources, links, language.summary);
  } catch (e) {
    if (e instanceof SummaryError) throw new PermanentError(e.message);
    throw e;
  }

  await savePlan(db, output, result, used, skipped);
}

/** Reemplaza los módulos e ítems generados antes por los nuevos. Los temas e ítems creados a mano no se tocan. */
export async function savePlan(
  db: AdminClient,
  output: Output,
  result: StudyPlanResult,
  used: { id: string; paged: boolean }[],
  skipped: PlanContent["skipped"],
): Promise<void> {
  const plan = result.plan;
  const subjectId = output.subject_id;
  const ref = (fuente: number, from: number, to: number): SourceRef | null => {
    const m = used[fuente - 1];
    if (!m) return null;
    const a = m.paged ? Math.max(0, Math.trunc(from)) : 0;
    const b = m.paged ? Math.max(a, Math.trunc(to)) : 0;
    return { material_id: m.id, from: a, to: b };
  };
  const refs = (...r: (SourceRef | null)[]) => r.filter((x): x is SourceRef => x !== null) as unknown as NonNullable<Json>;

  // Ejercicios que el alumno ya marcó como hechos: siguen hechos si el enunciado es el mismo.
  const { data: doneRows, error: dErr } = await db
    .from("subject_items")
    .select("title, done_at")
    .eq("subject_id", subjectId)
    .eq("kind", "exercise")
    .not("done_at", "is", null);
  if (dErr) throw dErr;
  const done = new Map(doneRows.map((r) => [normalize(r.title), r.done_at]));

  await check(db.from("subject_items").delete().eq("subject_id", subjectId).eq("origin", "ai"));
  // Borra también los resúmenes de esos módulos y sus ejercicios (on delete cascade).
  await check(db.from("topics").delete().eq("subject_id", subjectId).eq("origin", "ai"));

  const moduleIds: string[] = [];
  for (const [i, mod] of plan.modulos.entries()) {
    const { data: topic, error } = await db
      .from("topics")
      .insert({
        subject_id: subjectId,
        title: mod.titulo.trim() || `Módulo ${i + 1}`,
        description: mod.descripcion.trim() || null,
        origin: "ai",
        position: i,
        refs: refs(...mod.fuentes.map((f) => ref(f.fuente, f.desde, f.hasta))),
      })
      .select("id")
      .single();
    if (error) throw error;
    moduleIds.push(topic.id);

    const content: ModuleContent = {
      module: {
        idea_central: mod.idea_central,
        puntos_clave: mod.puntos_clave,
        secciones: mod.secciones.map((s) => ({ titulo: s.titulo, resumen: s.resumen, ref: ref(s.fuente, s.desde, s.hasta) })),
        glosario: mod.glosario,
        preguntas: mod.preguntas,
      },
    };
    await check(
      db.from("ai_outputs").insert({
        topic_id: topic.id,
        subject_id: subjectId,
        kind: "summary",
        owner_id: output.owner_id,
        status: "ready",
        content: content as unknown as NonNullable<Json>,
        model: result.model,
        prompt_version: result.promptVersion,
      }),
    );
  }

  const items: ItemInsert[] = [
    ...plan.ejercicios.map((e, i) => ({
      subject_id: subjectId,
      topic_id: moduleIds[e.modulo - 1] ?? null,
      kind: "exercise" as const,
      title: e.enunciado.trim(),
      body: e.pista.trim() || null,
      difficulty: Math.min(3, Math.max(1, Math.round(e.dificultad || 1))),
      refs: refs(ref(e.fuente, e.pagina, e.pagina)),
      position: i,
      done_at: done.get(normalize(e.enunciado)) ?? null,
    })),
    ...plan.fechas.map((f, i) => ({
      subject_id: subjectId,
      kind: "date" as const,
      title: f.titulo.trim(),
      body: f.detalle.trim() || null,
      due_on: validDate(f.fecha),
      refs: refs(ref(f.fuente, f.pagina, f.pagina)),
      position: i,
    })),
    ...plan.enlaces
      .filter((l) => validUrl(l.url))
      .map((l, i) => ({
        subject_id: subjectId,
        kind: "link" as const,
        title: l.titulo.trim() || new URL(l.url).hostname,
        url: l.url.trim(),
        refs: refs(ref(l.fuente, l.pagina, l.pagina)),
        position: i,
      })),
    ...plan.datos.map((d, i) => ({
      subject_id: subjectId,
      kind: "fact" as const,
      title: d.titulo.trim(),
      body: d.detalle.trim() || null,
      refs: refs(ref(d.fuente, d.desde, d.hasta)),
      position: i,
    })),
  ].filter((it) => it.title);
  for (let i = 0; i < items.length; i += 200) {
    await check(db.from("subject_items").insert(items.slice(i, i + 200)));
  }

  const content: PlanContent = {
    counts: {
      modules: moduleIds.length,
      exercises: items.filter((x) => x.kind === "exercise").length,
      dates: items.filter((x) => x.kind === "date").length,
      links: items.filter((x) => x.kind === "link").length,
      facts: items.filter((x) => x.kind === "fact").length,
    },
    sources: used.map((u) => u.id),
    skipped,
  };
  await check(
    db
      .from("ai_outputs")
      .update({
        content: content as unknown as NonNullable<Json>,
        model: result.model,
        prompt_version: result.promptVersion,
        input_tokens:
          result.usage.input_tokens + (result.usage.cache_read_input_tokens ?? 0) + (result.usage.cache_creation_input_tokens ?? 0),
        output_tokens: result.usage.output_tokens,
        cost_usd: result.costUsd,
        status: "ready",
        error: null,
      })
      .eq("id", output.id),
  );
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function validDate(s: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(`${s.trim()}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3]) ? null : s.trim();
}

function validUrl(s: string): boolean {
  try {
    const u = new URL(s.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
