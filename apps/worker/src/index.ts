import { geminiEmbedder, missingApiKey, providerFromEnv } from "@kora/ai";
import type { Database } from "@kora/supabase";
import { createClient } from "@supabase/supabase-js";
import { setTimeout as sleep } from "node:timers/promises";
import { embedPendingChunks } from "./embed";
import { providerSummarizer, type AdminClient, type Job } from "./process";
import { claimJob, drainQueue, runJob } from "./queue";

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error("Faltan SUPABASE_URL y SUPABASE_SECRET_KEY. Copiá apps/worker/.env.example a .env.");
  process.exit(1);
}

const missing = missingApiKey();
if (missing) {
  console.error(`Falta ${missing} en apps/worker/.env (ver README, "Resúmenes de PDFs con IA").`);
  process.exit(1);
}

const provider = providerFromEnv();
const summarizer = providerSummarizer(provider);
const model = provider.model;
// El plan gratis de Gemini tiene pocos pedidos por minuto: por defecto, de a uno.
const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 1);
const pollMs = Number(process.env.WORKER_POLL_MS ?? 3000);
// WORKER_ONCE=true: vacía la cola y sale (para correrlo programado, por ejemplo en GitHub Actions).
const once = process.env.WORKER_ONCE === "true" || process.env.WORKER_ONCE === "1";
const maxMs = Number(process.env.WORKER_MAX_MINUTES ?? 0) * 60_000;
const deadline = maxMs > 0 ? Date.now() + maxMs : Infinity;

// Embeddings para las consultas: siempre con Gemini (plan gratis), aunque los resúmenes usen Claude.
const embedder = process.env.GEMINI_API_KEY ? geminiEmbedder() : null;
if (!embedder) console.warn("Sin GEMINI_API_KEY: no se generan embeddings para las consultas.");

const db: AdminClient = createClient<Database>(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    console.log(`Recibí ${signal}: termino los trabajos en curso y salgo.`);
    stopping = true;
  });
}

async function loop(slot: number) {
  if (once) {
    // Vacía la cola y sale; si algo vuelve a la cola para reintentar, espera hasta 3 minutos.
    try {
      await drainQueue(db, summarizer, model, { deadline, pollMs, waitForRetriesMs: 3 * 60_000, shouldStop: () => stopping });
      if (embedder && slot === 0) {
        const { embedded, stoppedBy } = await embedPendingChunks(db, embedder, { deadline });
        if (embedded || stoppedBy) console.log(`Embeddings: ${embedded} fragmentos${stoppedBy ? ` (cortó por ${stoppedBy})` : ""}.`);
      }
    } catch (e) {
      console.error(`[${slot}] No pude leer la cola:`, e);
      process.exitCode = 1;
    }
    return;
  }
  while (!stopping && Date.now() < deadline) {
    let job: Job | null = null;
    try {
      job = await claimJob(db);
    } catch (e) {
      console.error(`[${slot}] No pude leer la cola:`, e);
    }
    if (job) {
      await runJob(db, job, summarizer, model);
      continue;
    }
    // Sin resúmenes pendientes: aprovecha para completar embeddings, de a poco.
    let embedded = 0;
    if (embedder && slot === 0) {
      try {
        ({ embedded } = await embedPendingChunks(db, embedder, { maxChunks: 40 }));
      } catch (e) {
        console.error(`[${slot}] No pude generar embeddings:`, e);
      }
    }
    if (!embedded) await sleep(pollMs);
  }
}

console.log(
  `Worker de kora.ai: ${provider.name} (${model}), ${concurrency} en paralelo${once ? ", vacía la cola y sale" : ""}.`,
);
await Promise.all(Array.from({ length: concurrency }, (_, i) => loop(i)));
if (once && !process.exitCode) console.log("Cola vacía: listo.");
