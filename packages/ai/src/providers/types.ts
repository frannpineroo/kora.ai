import type { Summary } from "../summary-schema";
import type { TokenUsage } from "../pricing";

/** Parte del pedido al modelo, independiente del proveedor. */
export type PromptPart = { type: "text"; text: string } | { type: "pdf"; data: Uint8Array };

export interface ProviderResult {
  summary: Summary;
  /** Modelo que respondió (puede ser uno de respaldo). */
  model: string;
  usage: TokenUsage;
  /** Costo en USD; 0 en planes gratuitos, null si el modelo no está en la tabla de precios. */
  costUsd: number | null;
}

export interface SummaryProvider {
  name: "gemini" | "claude";
  model: string;
  generate(parts: PromptPart[], system: string): Promise<ProviderResult>;
}

export class SummaryError extends Error {
  constructor(
    message: string,
    readonly code: "refusal" | "max_tokens" | "invalid_output" | "empty",
  ) {
    super(message);
    this.name = "SummaryError";
  }
}
