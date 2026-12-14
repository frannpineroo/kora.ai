import "server-only";

import { missingApiKey } from "@kora/ai";

/**
 * "instant": la web resume apenas se sube el PDF (hace falta SUPABASE_SECRET_KEY
 * y la clave de IA en Vercel). "cron": lo hace el worker de GitHub Actions cada ~5 min.
 */
export type SummaryMode = "instant" | "cron";

export function summaryMode(): SummaryMode {
  return process.env.SUPABASE_SECRET_KEY && !missingApiKey() ? "instant" : "cron";
}
