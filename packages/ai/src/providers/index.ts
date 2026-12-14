import { claudeProvider } from "./claude";
import { geminiProvider } from "./gemini";
import type { SummaryProvider } from "./types";

export * from "./claude";
export * from "./gemini";
export * from "./types";

/**
 * Elige el proveedor según el entorno:
 * - KORA_AI_PROVIDER: "gemini" (por defecto, plan gratis) o "claude".
 * - KORA_AI_MODEL: modelo a usar (si no, el de cada proveedor).
 * - GEMINI_PAID=true: registra el costo de Gemini con precios pagos.
 * - KORA_AI_FALLBACK_MODELS: modelos Gemini de respaldo si el principal está saturado.
 */
export function providerFromEnv(env: NodeJS.ProcessEnv = process.env): SummaryProvider {
  const name = (env.KORA_AI_PROVIDER ?? "gemini").toLowerCase();
  const model = env.KORA_AI_MODEL || undefined;
  if (name === "claude") return claudeProvider({ model });
  if (name === "gemini") {
    // KORA_AI_FALLBACK_MODELS: lista separada por comas, o "none" para no usar respaldo.
    const raw = env.KORA_AI_FALLBACK_MODELS?.trim();
    const fallbackModels = raw === "none" ? [] : raw ? raw.split(",").map((m) => m.trim()) : undefined;
    return geminiProvider({ model, paid: env.GEMINI_PAID === "true", fallbackModels });
  }
  throw new Error(`KORA_AI_PROVIDER desconocido: "${env.KORA_AI_PROVIDER}". Usá "gemini" o "claude".`);
}

/** Devuelve el nombre de la variable con la clave que falta, o null si está todo. */
export function missingApiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const name = (env.KORA_AI_PROVIDER ?? "gemini").toLowerCase();
  if (name === "claude" && !env.ANTHROPIC_API_KEY) return "ANTHROPIC_API_KEY";
  if (name === "gemini" && !env.GEMINI_API_KEY) return "GEMINI_API_KEY";
  return null;
}
