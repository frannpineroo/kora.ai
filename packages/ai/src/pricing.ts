/**
 * Precios en USD por millón de tokens al 14/12/2026 (platform.claude.com/docs/en/about-claude/pricing).
 * Solo se usan para registrar el costo estimado de cada resumen.
 */
interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  /** Haiku 5.5 cobra más cuando el prompt supera 100.000 tokens. */
  longContext?: { threshold: number; input: number; output: number; cacheRead: number; cacheWrite5m: number };
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  // Gemini: entrada y salida del plan pago (ai.google.dev/gemini-api/docs/pricing). La caché se estima
  // al 10% de la entrada. En el plan gratis el costo se registra como 0.
  "gemini-3.5-flash": { input: 1.5, output: 9, cacheRead: 0.15, cacheWrite5m: 1.5 },
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5, cacheRead: 0.025, cacheWrite5m: 0.25 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite5m: 0.3 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite5m: 2.5 },
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite5m: 0.125,
    longContext: { threshold: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite5m: 0.625 },
  },
};

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** Costo estimado en USD de una llamada. Devuelve null si el modelo no está en la tabla. */
export function estimateCostUsd(model: string, usage: TokenUsage): number | null {
  const base = MODEL_PRICES[model];
  if (!base) return null;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const promptTokens = usage.input_tokens + cacheRead + cacheWrite;
  const p = base.longContext && promptTokens > base.longContext.threshold ? base.longContext : base;
  const usd =
    (usage.input_tokens * p.input +
      usage.output_tokens * p.output +
      cacheRead * p.cacheRead +
      cacheWrite * p.cacheWrite5m) /
    1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cache_read_input_tokens: (a.cache_read_input_tokens ?? 0) + (b.cache_read_input_tokens ?? 0),
    cache_creation_input_tokens: (a.cache_creation_input_tokens ?? 0) + (b.cache_creation_input_tokens ?? 0),
  };
}
