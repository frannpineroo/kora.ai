import { missingApiKey, providerFromEnv } from "@kora/ai";
import type { Database } from "@kora/supabase";
import { createClient } from "@supabase/supabase-js";
import { setTimeout as sleep } from "node:timers/promises";
import { PermanentError, processJob, providerSummarizer, type AdminClient, type Job } from "./process";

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

async function claim(): Promise<Job | null> {
  const { data, error } = await db.rpc("claim_ai_job");
  if (error) throw error;
  return data[0] ?? null;
}

async function runOne(job: Job) {
  const started = Date.now();
  try {
    await processJob(db, job, summarizer, model);
    await db.rpc("finish_ai_job", { p_job: job.job_id });
    console.log(`Trabajo ${job.job_id} listo en ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const retry = !(e instanceof PermanentError);
    console.error(`Trabajo ${job.job_id} falló (intento ${job.attempts}${retry ? "" : ", sin reintento"}): ${message}`);
    await db.rpc("finish_ai_job", { p_job: job.job_id, p_error: message, p_retry: retry });
  }
}

async function loop(slot: number) {
  while (!stopping && Date.now() < deadline) {
    let job: Job | null = null;
    try {
      job = await claim();
    } catch (e) {
      console.error(`[${slot}] No pude leer la cola:`, e);
      if (once) {
        process.exitCode = 1;
        return;
      }
    }
    if (job) await runOne(job);
    else if (once) return;
    else await sleep(pollMs);
  }
}

console.log(
  `Worker de kora.ai: ${provider.name} (${model}), ${concurrency} en paralelo${once ? ", vacía la cola y sale" : ""}.`,
);
await Promise.all(Array.from({ length: concurrency }, (_, i) => loop(i)));
if (once && !process.exitCode) console.log("Cola vacía: listo.");
