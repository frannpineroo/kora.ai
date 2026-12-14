import type { GoogleGenAI } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { geminiProvider, missingApiKey, providerFromEnv } from "../src/providers";
import { summarizePages, summarizePdfDocument, type Summary } from "../src/summary";

const summary: Summary = {
  titulo: "La célula",
  idea_central: "La célula es la unidad básica de la vida.",
  puntos_clave: ["Las mitocondrias producen energía."],
  secciones: [{ titulo: "Orgánulos", resumen: "Mitocondrias y núcleo.", paginas: [1] }],
  glosario: [],
  preguntas_repaso: ["¿Qué hace el núcleo?"],
};

function fakeGemini(response: Record<string, unknown> = {}) {
  const generateContent = vi.fn(async (_req: unknown) => ({
    text: JSON.stringify(summary),
    modelVersion: "gemini-3.5-flash",
    candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 31_000, candidatesTokenCount: 2_000, thoughtsTokenCount: 1_000 },
    ...response,
  }));
  return { client: { models: { generateContent } } as unknown as GoogleGenAI, generateContent };
}

describe("geminiProvider", () => {
  it("pide JSON con el esquema del resumen y registra costo 0 en el plan gratis", async () => {
    const { client, generateContent } = fakeGemini();
    const result = await summarizePages(["texto de la página uno"], { provider: geminiProvider({ client }) });

    const req = generateContent.mock.calls[0]![0] as Record<string, any>;
    expect(req.model).toBe("gemini-3.5-flash");
    expect(req.config.responseMimeType).toBe("application/json");
    expect(req.config.responseJsonSchema.properties.puntos_clave).toBeDefined();
    expect(req.config.systemInstruction).toContain("kora.ai");
    expect(req.contents[0].parts[0].text).toContain("[[página 1]]");

    expect(result.summary).toEqual(summary);
    expect(result.usage).toMatchObject({ input_tokens: 31_000, output_tokens: 3_000 });
    expect(result.costUsd).toBe(0);
  });

  it("calcula el costo con precios pagos si GEMINI_PAID", async () => {
    const { client } = fakeGemini();
    const result = await summarizePages(["hola"], { provider: geminiProvider({ client, paid: true }) });
    expect(result.costUsd).toBeCloseTo((31_000 * 1.5 + 3_000 * 9) / 1e6, 6);
  });

  it("manda el PDF entero cuando es escaneado", async () => {
    const { client, generateContent } = fakeGemini();
    await summarizePdfDocument(new Uint8Array([37, 80, 68, 70]), { provider: geminiProvider({ client }) });
    const req = generateContent.mock.calls[0]![0] as Record<string, any>;
    expect(req.contents[0].parts[0].inlineData).toEqual({ mimeType: "application/pdf", data: "JVBERg==" });
  });

  it("si el modelo está saturado (503) o sin cuota (429) pasa al de respaldo", async () => {
    const { client, generateContent } = fakeGemini({ modelVersion: "gemini-3.5-flash-lite" });
    generateContent
      .mockImplementationOnce(async () => {
        throw Object.assign(new Error("This model is currently experiencing high demand."), { status: 503 });
      });
    const result = await summarizePages(["hola"], { provider: geminiProvider({ client }) });
    expect(generateContent.mock.calls.map((c) => (c[0] as { model: string }).model)).toEqual([
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
    ]);
    expect(result.model).toBe("gemini-3.5-flash-lite");

    const quota = fakeGemini();
    quota.generateContent.mockImplementation(async () => {
      throw Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });
    });
    await expect(summarizePages(["hola"], { provider: geminiProvider({ client: quota.client }) })).rejects.toMatchObject({ status: 429 });
    expect(quota.generateContent).toHaveBeenCalledTimes(3);
  });

  it("no cambia de modelo ante errores que no son de saturación", async () => {
    const { client, generateContent } = fakeGemini();
    generateContent.mockImplementation(async () => {
      throw Object.assign(new Error("API key not valid"), { status: 400 });
    });
    await expect(summarizePages(["hola"], { provider: geminiProvider({ client }) })).rejects.toMatchObject({ status: 400 });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("rechaza respuestas bloqueadas, cortadas o con JSON inválido", async () => {
    const blocked = fakeGemini({ candidates: [{ finishReason: "SAFETY" }] });
    await expect(summarizePages(["hola"], { provider: geminiProvider({ client: blocked.client }) })).rejects.toMatchObject({ code: "refusal" });
    const cut = fakeGemini({ candidates: [{ finishReason: "MAX_TOKENS" }] });
    await expect(summarizePages(["hola"], { provider: geminiProvider({ client: cut.client }) })).rejects.toMatchObject({ code: "max_tokens" });
    const bad = fakeGemini({ text: "{\"titulo\": 1}" });
    await expect(summarizePages(["hola"], { provider: geminiProvider({ client: bad.client }) })).rejects.toMatchObject({ code: "invalid_output" });
  });
});

describe("providerFromEnv", () => {
  it("usa Gemini por defecto y Claude si se pide", () => {
    expect(providerFromEnv({})).toMatchObject({ name: "gemini", model: "gemini-3.5-flash" });
    expect(providerFromEnv({ KORA_AI_PROVIDER: "claude" })).toMatchObject({ name: "claude", model: "claude-opus-5-5" });
    expect(providerFromEnv({ KORA_AI_MODEL: "gemini-2.5-flash" }).model).toBe("gemini-2.5-flash");
    expect(() => providerFromEnv({ KORA_AI_PROVIDER: "otro" })).toThrow();
  });

  it("avisa qué clave falta", () => {
    expect(missingApiKey({})).toBe("GEMINI_API_KEY");
    expect(missingApiKey({ GEMINI_API_KEY: "x" })).toBeNull();
    expect(missingApiKey({ KORA_AI_PROVIDER: "claude" })).toBe("ANTHROPIC_API_KEY");
  });
});
