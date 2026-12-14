"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert, Spinner } from "@/components/ui/feedback";
import { CheckIcon, SparkIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";
import { friendlyAiError } from "@/lib/ai-errors";
import { isPlanContent } from "@/lib/study";
import { createClient } from "@/lib/supabase/client";
import type { SummaryMode } from "@/lib/summaries";
import type { PlanOutput, QueueInfo } from "./types";

const POLL_MS = 8_000;
/** Recién terminado: se muestra el "Listo" durante este rato. */
const FRESH_MS = 15 * 60_000;

/**
 * Quien lo usa le pone key con el id, estado y fecha del plan: así vuelve a arrancar
 * con lo que trae el servidor después de un refresh.
 *
 * Estado del pedido "organizar la materia": en cola, leyendo, falló o listo.
 * Siempre dice qué está pasando y qué va a pasar después (nada de "En cola" sin explicación).
 */
export function OrganizeStatus({
  subjectId,
  userId,
  plan: initialPlan,
  queue: initialQueue,
  mode,
  sourceTitles,
  hasFiles,
  newSince,
  compact,
}: {
  subjectId: string;
  userId: string;
  plan: PlanOutput | null;
  queue: QueueInfo | null;
  mode: SummaryMode;
  sourceTitles: Record<string, string>;
  hasFiles: boolean;
  newSince: number;
  compact?: boolean;
}) {
  const dict = useT();
  const t = dict.organize;
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [plan, setPlan] = useState(initialPlan);
  const [queue, setQueue] = useState(initialQueue);
  const [now, setNow] = useState(() => Date.now());
  const [retrying, setRetrying] = useState(false);

  const waiting = plan?.status === "pending" || plan?.status === "processing";
  const planId = plan?.id;

  // En vivo: cuando el plan cambia de estado, se refresca la página para traer módulos e ítems.
  useEffect(() => {
    if (!planId || !waiting) return;
    const channel = supabase
      .channel(`plan-${planId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "ai_outputs", filter: `id=eq.${planId}` },
        (payload) => {
          const row = payload.new as PlanOutput;
          setPlan((p) => (p ? { ...p, ...row } : p));
          if (row.status === "ready" || row.status === "failed") router.refresh();
        },
      )
      .subscribe();
    const timer = setInterval(async () => {
      const [{ data: out }, { data: info }] = await Promise.all([
        supabase.from("ai_outputs").select("id, status, content, error, created_at, updated_at").eq("id", planId).maybeSingle(),
        supabase.rpc("summary_queue_info", { p_outputs: [planId] }),
      ]);
      setNow(Date.now());
      if (info?.[0]) setQueue(info[0]);
      if (out) {
        setPlan(out);
        if (out.status === "ready" || out.status === "failed") router.refresh();
      }
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [planId, waiting, supabase, router, userId]);

  async function kick() {
    try {
      await fetch("/api/resumenes", { method: "POST" });
    } catch {
      // Sin red: lo toma el worker programado.
    }
  }

  async function retry() {
    if (!plan) return;
    setRetrying(true);
    const { error } = await supabase.rpc("retry_material_summary", { p_output: plan.id });
    setRetrying(false);
    if (error) return;
    setPlan({ ...plan, status: "pending", error: null, updated_at: new Date().toISOString() });
    void kick();
  }

  if (!plan) return null;

  if (waiting) {
    const since = Date.parse(plan.updated_at || plan.created_at);
    const minutes = Math.floor(Math.max(0, now - since) / 60_000);
    const retryingJob = queue && queue.attempts > 0 && queue.job_status === "queued";
    const detail = retryingJob
      ? t.attemptFailed(queue.attempts, queue.max_attempts, friendlyAiError(queue.last_error, dict.materials)) +
        " " +
        (Date.parse(queue.run_after) > now
          ? dict.materials.until(Math.ceil((Date.parse(queue.run_after) - now) / 1000))
          : mode === "instant"
            ? dict.materials.retryInSeconds
            : dict.materials.retryOnCron) +
        "."
      : plan.status === "processing"
        ? t.working(dict.materials.ago(minutes))
        : `${dict.materials.queuedFor(dict.materials.ago(minutes))}${queue && queue.ahead > 0 ? ` · ${dict.materials.ahead(queue.ahead)}` : ""}. ${
            mode === "instant" ? dict.materials.startsSoon : dict.materials.cronHint
          }`;
    const slow = !retryingJob && now - since > (mode === "instant" ? 6 : 25) * 60_000;
    return (
      <section
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[24px] border border-line bg-surface px-6 py-5"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Spinner className="size-5" />
        </span>
        <span className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <span className="font-display text-[19px]">{plan.status === "processing" ? t.workingTitle : t.queuedTitle}</span>
          <span className="text-[13.5px] text-muted">{detail}</span>
          <span className="mt-1 h-1.5 w-full max-w-[320px] overflow-hidden rounded-full bg-hover" aria-hidden="true">
            <span className="block h-full w-1/3 animate-[kora-indeterminate_1.4s_ease-in-out_infinite] rounded-full bg-accent" />
          </span>
        </span>
        {(slow || (retryingJob && mode === "instant" && Date.parse(queue.run_after) <= now)) && mode === "instant" && (
          <Button size="sm" variant="secondary" onClick={() => void kick()}>
            {dict.materials.processNow}
          </Button>
        )}
      </section>
    );
  }

  if (plan.status === "failed") {
    return (
      <Alert
        title={t.failedTitle}
        action={
          <Button size="sm" variant="primary" loading={retrying} onClick={() => void retry()}>
            {dict.common.retry}
          </Button>
        }
      >
        {t.failedBody(friendlyAiError(plan.error, dict.materials))}
      </Alert>
    );
  }

  const content = isPlanContent(plan.content) ? plan.content : null;
  const fresh = now - Date.parse(plan.updated_at) < FRESH_MS;
  const skipped = content?.skipped ?? [];

  return (
    <>
      {fresh && content && !compact && (
        <p className="flex items-center gap-2 text-sm text-accent-text" role="status">
          <CheckIcon size={15} />
          {t.ready(content.counts.modules, content.counts.exercises, content.counts.dates)}
        </p>
      )}
      {fresh && content && compact && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-accent-soft px-5 py-3.5 text-sm text-accent-text" role="status">
          <CheckIcon size={16} />
          <span className="flex-1">{t.ready(content.counts.modules, content.counts.exercises, content.counts.dates)}</span>
        </div>
      )}
      {skipped.length > 0 && (
        <Alert tone="warn" title={t.skippedTitle}>
          {skipped.map((s) => (
            <span key={s.material_id} className="block">
              {sourceTitles[s.material_id] ?? s.title}: {s.reason}.
            </span>
          ))}
        </Alert>
      )}
      {newSince > 0 && hasFiles && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] border border-dashed border-line-strong px-5 py-3.5 text-sm text-muted">
          <SparkIcon size={16} className="text-accent-text" />
          <span className="flex-1">{t.newSources(newSince)}</span>
          <Link href={`/materias/${subjectId}?vista=fuentes`} className="font-medium text-accent-text hover:underline">
            {t.reorganizeLink}
          </Link>
        </div>
      )}
    </>
  );
}
