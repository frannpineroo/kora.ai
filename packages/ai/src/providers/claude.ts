import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { estimateCostUsd } from "../pricing";
import { SummarySchema } from "../summary-schema";
import { SummaryError, type PromptPart, type SummaryProvider } from "./types";

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

/** Claude (API de Anthropic, paga). Necesita ANTHROPIC_API_KEY. */
export function claudeProvider(opts: { client?: Anthropic; model?: string } = {}): SummaryProvider {
  const model = opts.model ?? DEFAULT_CLAUDE_MODEL;
  return {
    name: "claude",
    model,
    async generate(parts: PromptPart[], system: string) {
      const client = opts.client ?? new Anthropic();
      const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = parts.map((p) =>
        p.type === "text"
          ? { type: "text", text: p.text }
          : {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: Buffer.from(p.data).toString("base64") },
            },
      );

      const response = await client.beta.messages.parse({
        model,
        max_tokens: 16000,
        // Si el clasificador de seguridad rechaza el pedido, la API reintenta con otro modelo.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        output_config: { effort: "low", format: zodOutputFormat(SummarySchema) },
        messages: [{ role: "user", content }],
      });

      if (response.stop_reason === "refusal") {
        throw new SummaryError("El modelo no pudo resumir este documento.", "refusal");
      }
      if (response.stop_reason === "max_tokens") {
        throw new SummaryError("El resumen quedó cortado. Probá con un documento más corto.", "max_tokens");
      }
      if (!response.parsed_output) {
        throw new SummaryError("La respuesta del modelo no tuvo el formato esperado.", "invalid_output");
      }
      return {
        summary: response.parsed_output,
        model: response.model,
        usage: response.usage,
        costUsd: estimateCostUsd(response.model, response.usage),
      };
    },
  };
}
