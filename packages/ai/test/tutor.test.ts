import { describe, expect, it } from "vitest";
import { batchByTokens, documentForEmbedding, queryForEmbedding, toPgVector } from "../src/embeddings";
import {
  NOT_FOUND_MARKER,
  citedSourceNumbers,
  splitNotFound,
  streamTutorAnswer,
  stripCitations,
  tutorSystemPrompt,
  tutorUserPrompt,
} from "../src/tutor";

describe("citas", () => {
  it("devuelve los números citados en orden y sin repetir, ignorando los que no existen", () => {
    expect(citedSourceNumbers("Uno [2]. Dos [1][2]. Tres [9].", 3)).toEqual([2, 1]);
  });
  it("saca las citas del historial", () => {
    expect(stripCitations("La función es continua [1][3]. Fin [2].")).toBe("La función es continua. Fin.");
  });
  it("detecta la marca de 'no está en tus apuntes'", () => {
    expect(splitNotFound(`  ${NOT_FOUND_MARKER} No lo encontré.`)).toEqual({ notFound: true, text: "No lo encontré." });
    expect(splitNotFound("Sí, existe.")).toEqual({ notFound: false, text: "Sí, existe." });
  });
});

describe("prompts", () => {
  it("numera los fragmentos con documento y página", () => {
    const p = tutorUserPrompt("¿Qué es un límite?", [
      { n: 1, chunkId: 1, materialId: "m", materialTitle: 'Unidad "2"', topicId: null, page: 9, content: "Texto" },
    ]);
    expect(p).toContain(`<fragmento n="1" documento="Unidad '2'" pagina="9">`);
    expect(p).toContain("Pregunta: ¿Qué es un límite?");
  });
  it("solo con apuntes pide la marca; en modo general no", () => {
    expect(tutorSystemPrompt({ subjectName: "AM I", scopeLabel: "toda la materia" })).toContain(NOT_FOUND_MARKER);
    expect(tutorSystemPrompt({ subjectName: "AM I", scopeLabel: "x", mode: "general" })).not.toContain(NOT_FOUND_MARKER);
  });
});

describe("embeddings", () => {
  it("arma pedidos que no pasan el límite de tokens", () => {
    const texts = Array.from({ length: 10 }, () => "a".repeat(3500 * 2)); // ~2000 tokens cada uno
    const batches = batchByTokens(texts, 6000);
    expect(batches.map((b) => b.length)).toEqual([3, 3, 3, 1]);
    expect(batches.flat()).toEqual([...Array(10).keys()]);
  });
  it("escribe la tarea en el texto y formatea vectores para pgvector", () => {
    expect(documentForEmbedding(null, "hola")).toBe("title: none | text: hola");
    expect(queryForEmbedding("¿qué?")).toBe("task: question answering | query: ¿qué?");
    expect(toPgVector([0.5, -1])).toBe("[0.5,-1]");
  });
});

describe("streamTutorAnswer", () => {
  const req = { subjectName: "AM I", scopeLabel: "toda la materia", question: "¿?", sources: [] };
  const fakeClient = (impl: (model: string) => Promise<AsyncIterable<{ text?: string; modelVersion?: string }>>) =>
    ({ models: { generateContentStream: ({ model }: { model: string }) => impl(model) } }) as never;
  async function* chunks(...texts: string[]) {
    for (const text of texts) yield { text };
  }

  it("pasa al modelo de respaldo si el principal está saturado antes de escribir", async () => {
    const tried: string[] = [];
    const client = fakeClient(async (model) => {
      tried.push(model);
      if (model === "a") throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
      return chunks("Hola ", "mundo");
    });
    const out: string[] = [];
    for await (const ev of streamTutorAnswer(req, { client, model: "a", fallbackModels: ["b"] })) {
      if (ev.type === "text") out.push(ev.text);
    }
    expect(tried).toEqual(["a", "b"]);
    expect(out.join("")).toBe("Hola mundo");
  });

  it("no reintenta con errores que no son de cuota", async () => {
    const client = fakeClient(async () => {
      throw new Error("400 INVALID_ARGUMENT");
    });
    await expect(async () => {
      for await (const _ of streamTutorAnswer(req, { client, model: "a", fallbackModels: ["b"] })) void _;
    }).rejects.toThrow("400");
  });
});
