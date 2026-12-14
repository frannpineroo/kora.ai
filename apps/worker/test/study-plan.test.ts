/**
 * "Organizar la materia" de punta a punta contra Supabase local.
 * Se saltea si no hay SUPABASE_URL, SUPABASE_SECRET_KEY y SUPABASE_ANON_KEY.
 * El plan lo arma un modelo falso: no llama a ninguna API de IA.
 */
import type { PlanSource, StudyPlan, StudyPlanResult } from "@kora/ai";
import type { Database } from "@kora/supabase";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { processJob, type Summarizer } from "../src/process";

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const anon = process.env.SUPABASE_ANON_KEY;

async function makePdf(pages: string[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([595, 842]);
    const filler = "Texto de relleno para que la pagina tenga contenido suficiente como un apunte real.";
    [...lines, filler, filler, filler].forEach((l, i) => page.drawText(l, { x: 40, y: 800 - i * 18, size: 10, font }));
  }
  return doc.save();
}

const plan = (modules: string[]): StudyPlan => ({
  modulos: modules.map((titulo, i) => ({
    titulo,
    descripcion: `Descripción de ${titulo}`,
    fuentes: [{ fuente: 1, desde: i + 1, hasta: i + 2 }],
    idea_central: `Idea de ${titulo}`,
    puntos_clave: ["Punto 1", "Punto 2"],
    secciones: [{ titulo: "Sección", resumen: "Resumen de la sección", fuente: 1, desde: i + 1, hasta: i + 1 }],
    glosario: [{ termino: "Vector", definicion: "Lista de números" }],
    preguntas: [{ pregunta: "¿Qué es un vector?", respuesta: "Una lista de números." }],
  })),
  ejercicios: [
    { modulo: 1, enunciado: "Calcular el producto interno de u y v.", pista: "Multiplicá coordenada a coordenada.", dificultad: 1, fuente: 1, pagina: 2 },
    { modulo: 2, enunciado: "Derivar f(x) = x².", pista: "Regla de la potencia.", dificultad: 5, fuente: 1, pagina: 3 },
    { modulo: 9, enunciado: "Ejercicio sin módulo.", pista: "", dificultad: 2, fuente: 7, pagina: 0 },
  ],
  fechas: [
    { titulo: "1.er parcial", fecha: "2027-03-26", detalle: "Módulos 1 y 2", fuente: 1, pagina: 1 },
    { titulo: "Recuperatorio", fecha: "26/3", detalle: "A confirmar", fuente: 1, pagina: 1 },
  ],
  enlaces: [
    { titulo: "Campus", url: "https://campus.example.edu/mia", fuente: 1, pagina: 1 },
    { titulo: "Roto", url: "javascript:alert(1)", fuente: 1, pagina: 1 },
  ],
  datos: [{ titulo: "Cómo se aprueba", detalle: "Dos parciales con 6.", fuente: 1, desde: 1, hasta: 1 }],
});

describe.skipIf(!url || !secret || !anon)("organizar la materia (Supabase local)", () => {
  it("lee las fuentes de la materia, arma módulos e ítems y respeta lo hecho al reorganizar", async () => {
    const admin = createClient<Database>(url!, secret!, { auth: { persistSession: false } });
    const email = `alumno-${randomUUID()}@example.com`;
    const password = "clave-de-prueba-123";
    await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user = createClient<Database>(url!, anon!, { auth: { persistSession: false } });
    const { data: session } = await user.auth.signInWithPassword({ email, password });
    const uid = session.user!.id;

    const { data: subject } = await user.from("subjects").insert({ name: "Matemáticas en IA", owner_id: uid }).select().single();
    const subjectId = subject!.id;

    // Sin archivos no se puede organizar.
    const { error: noFiles } = await user.rpc("request_subject_organization", { p_subject: subjectId });
    expect(noFiles?.message).toMatch(/al menos un PDF/);

    // Fuente a nivel materia (sin tema) y un enlace.
    const bytes = await makePdf([
      ["Programa de la materia", "1er parcial: 26 de marzo"],
      ["Modulo 1: Algebra lineal", "Ejercicio 1: producto interno"],
      ["Modulo 2: Calculo", "Ejercicio 2: derivar x al cuadrado"],
    ]);
    const id = randomUUID();
    const path = `${subjectId}/${id}/mia.pdf`;
    const { error: matErr } = await user.from("materials").insert({
      id,
      subject_id: subjectId,
      kind: "pdf",
      title: "MIA",
      storage_path: path,
      mime_type: "application/pdf",
      size_bytes: bytes.byteLength,
    });
    expect(matErr).toBeNull();
    expect((await user.storage.from("materials").upload(path, bytes, { contentType: "application/pdf" })).error).toBeNull();
    const { error: linkErr } = await user
      .from("materials")
      .insert({ subject_id: subjectId, kind: "video_url", title: "youtube.com", external_url: "https://youtube.com/watch?v=x" });
    expect(linkErr).toBeNull();

    // Un tema creado a mano: no se toca al organizar.
    const { data: own } = await user.from("topics").insert({ subject_id: subjectId, title: "Mis notas" }).select().single();

    const seen: { subject: string; sources: PlanSource[]; links: number }[] = [];
    let modules = ["Álgebra lineal", "Cálculo"];
    const summarizer: Summarizer = {
      pages: async () => {
        throw new Error("no debería resumir PDFs sueltos");
      },
      scannedPdf: async () => {
        throw new Error("no debería leer con visión");
      },
      organize: async (subjectName, sources, links): Promise<StudyPlanResult> => {
        seen.push({ subject: subjectName, sources, links: links.length });
        return {
          plan: plan(modules),
          model: "fake",
          usage: { input_tokens: 1000, output_tokens: 500 },
          costUsd: 0,
          promptVersion: "study-plan-v1",
        };
      },
    };

    const claimFor = async (outputId: string) => {
      for (;;) {
        const { data } = await admin.rpc("claim_ai_job");
        const job = data?.[0];
        expect(job).toBeTruthy();
        if (job!.ai_output_id === outputId) return job!;
        await admin.rpc("finish_ai_job", { p_job: job!.job_id });
      }
    };

    const { data: out1, error: reqErr } = await user.rpc("request_subject_organization", { p_subject: subjectId });
    expect(reqErr).toBeNull();
    // Pedirlo dos veces mientras está pendiente no duplica.
    expect((await user.rpc("request_subject_organization", { p_subject: subjectId })).data).toBe(out1);

    const job1 = await claimFor(out1!);
    await processJob(admin, job1, summarizer, "fake");
    await admin.rpc("finish_ai_job", { p_job: job1.job_id });

    expect(seen[0]!.subject).toBe("Matemáticas en IA");
    expect(seen[0]!.sources).toHaveLength(1);
    expect(seen[0]!.sources[0]!.pages[1]).toContain("Algebra lineal");
    expect(seen[0]!.links).toBe(1);

    const { data: planRow } = await user.from("ai_outputs").select("status, content").eq("id", out1!).single();
    expect(planRow!.status).toBe("ready");
    expect(planRow!.content).toMatchObject({ counts: { modules: 2, exercises: 3, dates: 2, links: 1, facts: 1 } });

    const { data: topics } = await user.from("topics").select("id, title, origin, refs, position").eq("subject_id", subjectId).order("position");
    const ai = topics!.filter((t) => t.origin === "ai");
    expect(ai.map((t) => t.title)).toEqual(["Álgebra lineal", "Cálculo"]);
    expect(ai[0]!.refs).toEqual([{ material_id: id, from: 1, to: 2 }]);
    expect(topics!.some((t) => t.id === own!.id)).toBe(true);

    const { data: moduleSummary } = await user.from("ai_outputs").select("content").eq("topic_id", ai[0]!.id).single();
    expect(moduleSummary!.content).toMatchObject({ module: { idea_central: "Idea de Álgebra lineal" } });

    const { data: items } = await user.from("subject_items").select("*").eq("subject_id", subjectId).order("position");
    const exercises = items!.filter((i) => i.kind === "exercise");
    expect(exercises[0]!.topic_id).toBe(ai[0]!.id);
    expect(exercises[1]!.difficulty).toBe(3); // se acota a 1..3
    expect(exercises[2]!.topic_id).toBeNull();
    expect(exercises[2]!.refs).toEqual([]); // fuente inexistente
    const dates = items!.filter((i) => i.kind === "date");
    expect(dates.map((d) => d.due_on)).toEqual(["2027-03-26", null]);
    expect(items!.filter((i) => i.kind === "link").map((l) => l.url)).toEqual(["https://campus.example.edu/mia"]);

    // Los fragmentos quedan para las consultas con IA.
    const { count } = await user.from("material_chunks").select("*", { count: "exact", head: true }).eq("material_id", id);
    expect(count).toBeGreaterThan(0);

    // El alumno marca un ejercicio y otro usuario no ve nada.
    expect((await user.from("subject_items").update({ done_at: new Date().toISOString() }).eq("id", exercises[0]!.id)).error).toBeNull();
    const otherEmail = `otro-${randomUUID()}@example.com`;
    await admin.auth.admin.createUser({ email: otherEmail, password, email_confirm: true });
    const other = createClient<Database>(url!, anon!, { auth: { persistSession: false } });
    await other.auth.signInWithPassword({ email: otherEmail, password });
    expect((await other.from("subject_items").select("id").eq("subject_id", subjectId)).data).toEqual([]);
    expect((await other.rpc("request_subject_organization", { p_subject: subjectId })).error).not.toBeNull();

    // Volver a organizar: se rehacen los módulos, el tema propio queda y lo hecho sigue hecho.
    modules = ["Álgebra lineal y PCA", "Cálculo"];
    const { data: out2 } = await user.rpc("request_subject_organization", { p_subject: subjectId });
    expect(out2).not.toBe(out1);
    const job2 = await claimFor(out2!);
    await processJob(admin, job2, summarizer, "fake");
    await admin.rpc("finish_ai_job", { p_job: job2.job_id });

    const { data: topics2 } = await user.from("topics").select("id, title, origin").eq("subject_id", subjectId);
    expect(topics2!.filter((t) => t.origin === "ai").map((t) => t.title).sort()).toEqual(["Cálculo", "Álgebra lineal y PCA"]);
    expect(topics2!.some((t) => t.id === own!.id)).toBe(true);
    expect(topics2!.some((t) => t.id === ai[0]!.id)).toBe(false);
    const { data: items2 } = await user.from("subject_items").select("title, done_at").eq("subject_id", subjectId).eq("kind", "exercise");
    expect(items2!.find((i) => i.title.startsWith("Calcular"))!.done_at).not.toBeNull();
    expect(items2!.find((i) => i.title.startsWith("Derivar"))!.done_at).toBeNull();
    expect((await user.from("materials").select("status").eq("id", id).single()).data!.status).toBe("ready");
  });
});
