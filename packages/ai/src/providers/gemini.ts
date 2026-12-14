import { FinishReason, GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import { z } from "zod";
import { estimateCostUsd } from "../pricing";
import { SummarySchema } from "../summary-schema";
import { SummaryError, type GenerateOptions, type PromptPart, type SummaryProvider } from "./types";

/** Modelo Flash estable con plan gratuito en Google AI Studio (ai.google.dev/gemini-api/docs/pricing, 14/12/2026). */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

/**
 * Modelos de respaldo, en orden, para cuando el principal está saturado (503) o se agotó
 * su cuota gratis (429): cada modelo tiene su propia cuota. Ambos estables según
 * ai.google.dev/gemini-api/docs/models (14/12/2026).
 */
export const DEFAULT_GEMINI_FALLBACKS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

/** Errores en los que conviene probar otro modelo en vez de esperar. */
export function isOverloadError(e: unknown): boolean {
  const status = (e as { status?: unknown })?.status;
  if (typeof status === "number" && [429, 500, 502, 503, 504].includes(status)) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(msg);
}

// Sin "$schema": Gemini acepta un subconjunto de JSON Schema.
const jsonSchemas = new WeakMap<z.ZodType, object>();
function jsonSchemaFor(schema: z.ZodType): object {
  let cached = jsonSchemas.get(schema);
  if (!cached) {
    const { $schema: _ignored, ...rest } = z.toJSONSchema(schema);
    cached = rest;
    jsonSchemas.set(schema, cached);
  }
  return cached;
}

/**
 * Gemini (Google AI Studio). Necesita GEMINI_API_KEY.
 * `paid: false` (plan gratuito) registra costo 0. Ojo: en el plan gratuito Google
 * puede usar el contenido para mejorar sus productos.
 */
export function geminiProvider(
  opts: { client?: GoogleGenAI; model?: string; paid?: boolean; fallbackModels?: string[] } = {},
): SummaryProvider {
  const model = opts.model ?? DEFAULT_GEMINI_MODEL;
  const models = [model, ...(opts.fallbackModels ?? DEFAULT_GEMINI_FALLBACKS).filter((m) => m && m !== model)];
  return {
    name: "gemini",
    model,
    async generate<T>(parts: PromptPart[], system: string, gen: GenerateOptions<T> = {}) {
      let lastError: unknown;
      for (const [i, m] of models.entries()) {
        try {
          return await generateWith(m, parts, system, gen);
        } catch (e) {
          if (!isOverloadError(e) || i === models.length - 1) throw e;
          lastError = e;
          console.warn(`Gemini ${m} saturado o sin cuota; pruebo con ${models[i + 1]}.`);
        }
      }
      throw lastError;
    },
  };

  async function generateWith<T>(model: string, parts: PromptPart[], system: string, gen: GenerateOptions<T>) {
    const schema = (gen.schema ?? SummarySchema) as z.ZodType<T>;
    // El plan gratis devuelve 503/429 seguido en picos de demanda: reintentar unas veces antes de fallar.
    const ai =
      opts.client ??
      new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        // Pocos reintentos por modelo: si sigue saturado, conviene pasar al de respaldo.
        httpOptions: { retryOptions: { attempts: 2, initialDelay: 2, maxDelay: 10 } },
      });
    const contents: Part[] = parts.map((p) =>
      p.type === "text"
        ? { text: p.text }
        : { inlineData: { mimeType: "application/pdf", data: Buffer.from(p.data).toString("base64") } },
    );

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: contents }],
      config: {
        systemInstruction: system,
        responseMimeType: "application/json",
        responseJsonSchema: jsonSchemaFor(schema),
        maxOutputTokens: gen.maxOutputTokens ?? 16000,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const candidate = response.candidates?.[0];
    if (!candidate || response.promptFeedback?.blockReason || candidate.finishReason === FinishReason.SAFETY) {
      throw new SummaryError("El modelo no pudo resumir este documento.", "refusal");
    }
    if (candidate.finishReason === FinishReason.MAX_TOKENS) {
      throw new SummaryError("El resumen quedó cortado. Probá con un documento más corto.", "max_tokens");
    }

    let summary: T;
    try {
      summary = schema.parse(JSON.parse(response.text ?? ""));
    } catch {
      throw new SummaryError("La respuesta del modelo no tuvo el formato esperado.", "invalid_output");
    }

    const meta = response.usageMetadata ?? {};
    const cached = meta.cachedContentTokenCount ?? 0;
    const usage = {
      input_tokens: (meta.promptTokenCount ?? 0) - cached,
      output_tokens: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0),
      cache_read_input_tokens: cached,
      cache_creation_input_tokens: 0,
    };
    return {
      summary,
      model: response.modelVersion ?? model,
      usage,
      costUsd: opts.paid ? estimateCostUsd(model, usage) : 0,
    };
  }
}
