import { setTimeout as sleep } from "node:timers/promises";
import { PermanentError, processJob, type AdminClient, type Job, type Summarizer } from "./process";

export { providerSummarizer, type AdminClient, type Summarizer } from "./process";

export async function claimJob(db: AdminClient): Promise<Job | null> {
  const { data, error } = await db.rpc("claim_ai_job");
  if (error) throw error;
  return data[0] ?? null;
}

/** Procesa un trabajo y lo cierra. Devuelve "requeued" si volvió a la cola para reintentar. */
export async function runJob(
  db: AdminClient,
  job: Job,
  summarizer: Summarizer,
  model: string,
  log: Pick<Console, "log" | "error"> = console,
): Promise<"done" | "requeued" | "failed"> {
  const started = Date.now();
  try {
    await processJob(db, job, summarizer, model);
    await db.rpc("finish_ai_job", { p_job: job.job_id });
    log.log(`Trabajo ${job.job_id} listo en ${((Date.now() - started) / 1000).toFixed(1)} s`);
    return "done";
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const retry = !(e instanceof PermanentError);
    log.error(`Trabajo ${job.job_id} falló (intento ${job.attempts}${retry ? "" : ", sin reintento"}): ${message}`);
    await db.rpc("finish_ai_job", { p_job: job.job_id, p_error: message, p_retry: retry });
    return retry && job.attempts < 3 ? "requeued" : "failed";
  }
}

/**
 * Vacía la cola hasta `deadline` (ms epoch). Si un trabajo volvió a la cola para
 * reintentar, sigue esperando un rato (`waitForRetriesMs`) en vez de salir.
 */
export async function drainQueue(
  db: AdminClient,
  summarizer: Summarizer,
  model: string,
  opts: { deadline: number; pollMs?: number; waitForRetriesMs?: number; shouldStop?: () => boolean; log?: Pick<Console, "log" | "error"> },
): Promise<number> {
  const pollMs = opts.pollMs ?? 3000;
  const waitMs = opts.waitForRetriesMs ?? 0;
  let processed = 0;
  let lastRequeue = 0;
  while (!opts.shouldStop?.() && Date.now() < opts.deadline) {
    const job = await claimJob(db);
    if (job) {
      processed++;
      if ((await runJob(db, job, summarizer, model, opts.log)) === "requeued") lastRequeue = Date.now();
      continue;
    }
    if (Date.now() - lastRequeue > waitMs) return processed;
    await sleep(pollMs);
  }
  return processed;
}
