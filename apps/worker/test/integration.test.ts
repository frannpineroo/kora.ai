/**
 * Prueba de punta a punta contra Supabase local (`pnpm db:start` o `supabase start`).
 * Se saltea si no hay SUPABASE_URL y SUPABASE_SECRET_KEY en el entorno.
 * El resumen usa un modelo falso: no llama a la API de Claude.
 */
import { summaryPromptVersion, type SummaryResult } from "@kora/ai";
import type { Database } from "@kora/supabase";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { embedPendingChunks } from "../src/embed";
import { processJob, type Summarizer } from "../src/process";

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const anon = process.env.SUPABASE_ANON_KEY;
const MODEL = "claude-opus-5-5";

const fakeResult: SummaryResult = {
  summary: {
    titulo: "La célula",
    idea_central: "La célula es la unidad básica de la vida.",
    puntos_clave: ["Las mitocondrias producen energía."],
    secciones: [{ titulo: "Orgánulos", resumen: "Mitocondrias y núcleo.", paginas: [1] }],
    glosario: [],
    preguntas_repaso: ["¿Qué hace el núcleo?"],
  },
  model: MODEL,
  usage: { input_tokens: 1200, output_tokens: 300 },
  costUsd: 0.0108,
  promptVersion: "summary-v1",
};

async function makePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = [
    ["Universidad de Ejemplo", "La celula es la unidad basica de la vida.", "Todos los organismos estan formados por una o mas celulas.", "Pagina 1"],
    ["Universidad de Ejemplo", "Las mitocondrias producen la energia que usa la celula.", "Lo hacen mediante la respiracion celular, que consume oxigeno.", "Pagina 2"],
    ["Universidad de Ejemplo", "El nucleo guarda el material genetico de la celula.", "Ademas controla la sintesis de proteinas y la division celular.", "Pagina 3"],
  ];
  for (const lines of pages) {
    const page = doc.addPage([595, 842]);
    lines.forEach((l, i) => page.drawText(l, { x: 40, y: 800 - i * 18, size: 10, font }));
  }
  return doc.save();
}

describe.skipIf(!url || !secret || !anon)("flujo PDF → resumen (Supabase local)", () => {
  it("sube un PDF, pide el resumen, el worker lo procesa y el alumno lo ve", async () => {
    const admin = createClient<Database>(url!, secret!, { auth: { persistSession: false } });
    const email = `alumno-${randomUUID()}@example.com`;
    const password = "clave-de-prueba-123";
    const { error: signUpErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    expect(signUpErr).toBeNull();

    const user = createClient<Database>(url!, anon!, { auth: { persistSession: false } });
    const { data: session, error: loginErr } = await user.auth.signInWithPassword({ email, password });
    expect(loginErr).toBeNull();
    const uid = session.user!.id;

    const { data: subject } = await user.from("subjects").insert({ name: "Biología", owner_id: uid }).select().single();
    const { data: topic } = await user.from("topics").insert({ subject_id: subject!.id, title: "La célula" }).select().single();

    const bytes = await makePdf();
    const uploadPdf = async (title: string) => {
      const id = randomUUID();
      const path = `${subject!.id}/${id}/apunte.pdf`;
      const { error: matErr } = await user.from("materials").insert({
        id,
        topic_id: topic!.id,
        subject_id: subject!.id,
        kind: "pdf",
        title,
        storage_path: path,
        mime_type: "application/pdf",
        size_bytes: bytes.byteLength,
      });
      expect(matErr).toBeNull();
      const { error: upErr } = await user.storage.from("materials").upload(path, bytes, { contentType: "application/pdf" });
      expect(upErr).toBeNull();
      return id;
    };

    const calls: string[] = [];
    const languages: (string | undefined)[] = [];
    const summarizer: Summarizer = {
      pages: async (pages, _title, language) => {
        calls.push(pages.join(" "));
        languages.push(language);
        return { ...fakeResult, promptVersion: summaryPromptVersion(language) };
      },
      scannedPdf: async () => {
        throw new Error("no debería leer con visión un PDF con texto");
      },
    };

    // 1. Primer material: se extrae, se guarda en fragmentos y se resume.
    const m1 = await uploadPdf("Apunte de la célula");
    const { data: out1, error: reqErr } = await user.rpc("request_material_summary", { p_material: m1 });
    expect(reqErr).toBeNull();
    // Pedirlo dos veces no duplica.
    const { data: again } = await user.rpc("request_material_summary", { p_material: m1 });
    expect(again).toBe(out1);

    // Un usuario común no puede tomar trabajos.
    const { error: claimDenied } = await user.rpc("claim_ai_job");
    expect(claimDenied).not.toBeNull();

    const claimFor = async (outputId: string) => {
      for (;;) {
        const { data } = await admin.rpc("claim_ai_job");
        const job = data?.[0];
        expect(job).toBeTruthy();
        if (job!.ai_output_id === outputId) return job!;
        await admin.rpc("finish_ai_job", { p_job: job!.job_id }); // trabajos de otras corridas
      }
    };

    const job1 = await claimFor(out1!);
    await processJob(admin, job1, summarizer, MODEL);
    await admin.rpc("finish_ai_job", { p_job: job1.job_id });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("mitocondrias");

    const { data: seen } = await user.from("ai_outputs").select("*").eq("id", out1!).single();
    expect(seen!.status).toBe("ready");
    expect(seen!.cost_usd).toBeCloseTo(0.0108, 6);
    expect((seen!.content as { markdown: string }).markdown).toContain("# La célula");

    const { data: mat } = await user.from("materials").select("status, page_count, sha256").eq("id", m1).single();
    expect(mat).toMatchObject({ status: "ready", page_count: 3 });
    const { count } = await user.from("material_chunks").select("*", { count: "exact", head: true }).eq("material_id", m1);
    expect(count).toBeGreaterThan(0);

    // 2. Mismo archivo en otro material: se reutiliza el resumen sin llamar al modelo.
    const m2 = await uploadPdf("Copia del apunte");
    const { data: out2 } = await user.rpc("request_material_summary", { p_material: m2 });
    const job2 = await claimFor(out2!);
    await processJob(admin, job2, summarizer, MODEL);
    await admin.rpc("finish_ai_job", { p_job: job2.job_id });
    expect(calls).toHaveLength(1);
    const { data: reused } = await user.from("ai_outputs").select("status, cost_usd").eq("id", out2!).single();
    expect(reused).toMatchObject({ status: "ready", cost_usd: 0 });
    // …y se copian sus fragmentos, para poder consultarlo sin volver a leer el PDF.
    const { count: copied } = await user.from("material_chunks").select("*", { count: "exact", head: true }).eq("material_id", m2);
    expect(copied).toBe(count);
    const { data: m2row } = await user.from("materials").select("status, page_count").eq("id", m2).single();
    expect(m2row).toMatchObject({ status: "ready", page_count: 3 });

    // Embeddings para las consultas: se completan los que faltan y la búsqueda los encuentra.
    const fakeEmbedder = {
      model: "fake",
      embed: async (texts: string[]) => texts.map((t) => Array.from({ length: 1536 }, (_, i) => (t.includes("mitocondrias") ? 1 : 0.5) / (i + 1))),
    };
    const { embedded } = await embedPendingChunks(admin, fakeEmbedder, { subjectId: subject!.id });
    expect(embedded).toBeGreaterThanOrEqual(count!);
    const { data: ready } = await user.rpc("subject_chat_readiness", { p_subject: subject!.id });
    expect(ready!.every((r) => r.embedded === r.chunks)).toBe(true);
    const { data: hits } = await user.rpc("match_material_chunks", {
      p_subject: subject!.id,
      p_query: "mitocondrias",
      p_query_embedding: `[${(await fakeEmbedder.embed(["mitocondrias"]))[0].join(",")}]`,
    });
    expect(hits!.length).toBeGreaterThan(0);
    expect(hits![0].content).toContain("mitocondrias");

    // 3. Un error permanente deja el resumen en "failed" sin reintentos.
    const { data: out3 } = await user.rpc("request_material_summary", { p_material: m2 });
    expect(out3).toBe(out2); // ya está listo: devuelve el mismo
    await user.from("ai_outputs").delete().eq("id", out2!);
    const { data: out4 } = await user.rpc("request_material_summary", { p_material: m2 });
    const job4 = await claimFor(out4!);
    await admin.rpc("finish_ai_job", { p_job: job4.job_id, p_error: "PDF dañado", p_retry: false });
    const { data: failed } = await user.from("ai_outputs").select("status, error").eq("id", out4!).single();
    expect(failed).toMatchObject({ status: "failed", error: "PDF dañado" });

    // 4. Con "resúmenes siempre en inglés", el mismo archivo se resume de nuevo (no se reutiliza el de español)
    //    y los encabezados del Markdown salen en inglés.
    expect(languages).toEqual([undefined]);
    const { error: prefErr } = await user.from("profiles").update({ summary_language: "en" }).eq("id", uid);
    expect(prefErr).toBeNull();
    const m3 = await uploadPdf("Apunte en inglés");
    const { data: out5 } = await user.rpc("request_material_summary", { p_material: m3 });
    const job5 = await claimFor(out5!);
    await processJob(admin, job5, summarizer, MODEL);
    await admin.rpc("finish_ai_job", { p_job: job5.job_id });
    expect(languages).toEqual([undefined, "en"]);
    const { data: english } = await user.from("ai_outputs").select("status, prompt_version, content").eq("id", out5!).single();
    expect(english).toMatchObject({ status: "ready", prompt_version: summaryPromptVersion("en") });
    expect((english!.content as { markdown: string }).markdown).toContain("## Key points");

    // Un idioma que no existe no se puede guardar.
    const { error: badLang } = await user.from("profiles").update({ summary_language: "fr" }).eq("id", uid);
    expect(badLang).not.toBeNull();

    await admin.auth.admin.deleteUser(uid);
  }, 30_000);
});
