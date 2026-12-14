import { providerFromEnv } from "@kora/ai";
import type { Database } from "@kora/supabase";
import { drainQueue, providerSummarizer } from "@kora/worker/queue";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { after, NextResponse } from "next/server";
import { supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { summaryMode } from "@/lib/summaries";

// Vercel Hobby: hasta 300 s por función (incluye lo que corre en after()).
export const maxDuration = 300;

/**
 * Procesa la cola de resúmenes ahora mismo, en segundo plano, después de responder.
 * La llama la app al pedir o reintentar un resumen. Si faltan las claves en el
 * servidor, no hace nada y queda el worker programado de GitHub Actions.
 */
export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Necesitás iniciar sesión" }, { status: 401 });

  const mode = summaryMode();
  if (mode === "instant") {
    after(async () => {
      const db = createAdminClient<Database>(supabaseUrl, process.env.SUPABASE_SECRET_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const provider = providerFromEnv();
      try {
        await drainQueue(db, providerSummarizer(provider), provider.model, {
          // Margen para no quedar cortado por el límite de 300 s.
          deadline: Date.now() + 200_000,
          waitForRetriesMs: 90_000,
        });
      } catch (e) {
        console.error("No pude procesar la cola de resúmenes:", e);
      }
    });
  }
  return NextResponse.json({ mode });
}
