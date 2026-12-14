import { FinishReason, GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import { z } from "zod";
import { estimateCostUsd } from "../pricing";
import { SummarySchema } from "../summary-schema";
import { SummaryError, type PromptPart, type SummaryProvider } from "./types";

/** Modelo Flash estable con plan gratuito en Google AI Studio (ai.google.dev/gemini-api/docs/pricing, 14/12/2026). */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

// Sin "$schema": Gemini acepta un subconjunto de JSON Schema.
const { $schema: _ignored, ...responseJsonSchema } = z.toJSONSchema(SummarySchema);

/**
 * Gemini (Google AI Studio). Necesita GEMINI_API_KEY.
 * `paid: false` (plan gratuito) registra costo 0. Ojo: en el plan gratuito Google
 * puede usar el contenido para mejorar sus productos.
 */
export function geminiProvider(opts: { client?: GoogleGenAI; model?: string; paid?: boolean } = {}): SummaryProvider {
  const model = opts.model ?? DEFAULT_GEMINI_MODEL;
  return {
    name: "gemini",
    model,
    async generate(parts: PromptPart[], system: string) {
      // El plan gratis devuelve 503/429 seguido en picos de demanda: reintentar unas veces antes de fallar.
      const ai =
        opts.client ??
        new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { retryOptions: { attempts: 4, initialDelay: 3, maxDelay: 30 } },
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
          responseJsonSchema,
          maxOutputTokens: 16000,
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

      let summary;
      try {
        summary = SummarySchema.parse(JSON.parse(response.text ?? ""));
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
    },
  };
}
