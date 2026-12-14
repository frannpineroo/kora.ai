"use client";

import type { Database } from "@kora/supabase";
import { useCallback, useEffect, useMemo, useState } from "react";
import { NotesIllustration, UploadIllustration } from "@/components/illustrations";
import { SummaryView, type SummaryContent, type SummaryTab } from "@/components/summary-view";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Spinner } from "@/components/ui/feedback";
import { FileIcon, TrashIcon, UploadIcon } from "@/components/ui/icons";
import { ActionsMenu } from "@/components/ui/menu";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/i18n/client";
import type { Dictionary } from "@/i18n/dictionaries";
import type { SummaryMode } from "@/lib/summaries";

type MaterialsText = Dictionary["materials"];

type Material = Pick<
  Database["public"]["Tables"]["materials"]["Row"],
  "id" | "title" | "kind" | "status" | "error" | "page_count" | "size_bytes" | "storage_path" | "created_at"
>;
type Output = Pick<
  Database["public"]["Tables"]["ai_outputs"]["Row"],
  "id" | "kind" | "status" | "content" | "error" | "owner_id" | "cost_usd" | "created_at" | "updated_at"
>;
export type MaterialWithSummary = Material & { summary: Output | null };
export type QueueInfo = Database["public"]["Functions"]["summary_queue_info"]["Returns"][number];

const MAX_BYTES = 50 * 1024 * 1024;
const POLL_MS = 10_000;
/** Más que esto en cola se considera "tardando más de lo normal". */
const SLOW_MS: Record<SummaryMode, number> = { instant: 3 * 60_000, cron: 20 * 60_000 };

export function TopicMaterials({
  topicId,
  subjectId,
  userId,
  initial,
  initialQueue,
  mode,
  initialPdf,
  initialView = "resumen",
}: {
  topicId: string;
  subjectId: string;
  userId: string;
  initial: MaterialWithSummary[];
  initialQueue: QueueInfo[];
  mode: SummaryMode;
  /** ?pdf= : PDF a abrir en la columna de lectura. */
  initialPdf?: string;
  /** ?vista= : pestaña inicial de ese resumen. */
  initialView?: SummaryTab;
}) {
  const dict = useT();
  const t = dict.materials;
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [queue, setQueue] = useState(() => new Map(initialQueue.map((q) => [q.ai_output_id, q])));
  const [uploading, setUploading] = useState<{ name: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(initialPdf ?? null);
  const [now, setNow] = useState(() => Date.now());

  const waiting = items.flatMap((m) =>
    m.summary && (m.summary.status === "pending" || m.summary.status === "processing") ? [m.summary.id] : [],
  );
  const waitingKey = waiting.join(",");

  /** Pide al servidor que procese la cola ya (si tiene las claves; si no, espera al worker programado). */
  const kick = useCallback(async () => {
    try {
      await fetch("/api/resumenes", { method: "POST" });
    } catch {
      // Sin red: lo toma el worker programado.
    }
  }, []);

  // Estado en vivo: cambios en los materiales del tema y en mis resúmenes.
  useEffect(() => {
    const channel = supabase
      .channel(`topic-${topicId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "materials", filter: `topic_id=eq.${topicId}` },
        (payload) => {
          const row = payload.new as Material;
          if (!row?.id) return;
          setItems((prev) => prev.map((m) => (m.id === row.id ? { ...m, ...row } : m)));
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ai_outputs", filter: `owner_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as Output & { material_id: string | null };
          if (!row?.id || row.kind !== "summary") return;
          setItems((prev) => prev.map((m) => (m.id === row.material_id ? { ...m, summary: row } : m)));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, topicId, userId]);

  // Mientras haya resúmenes en curso: refrescar estado y cola cada 10 s (por si el tiempo real se corta).
  useEffect(() => {
    if (!waitingKey) return;
    const ids = waitingKey.split(",");
    let cancelled = false;
    async function poll() {
      const [{ data: outputs }, { data: info }] = await Promise.all([
        supabase
          .from("ai_outputs")
          .select("id, kind, status, content, error, owner_id, cost_usd, created_at, updated_at, material_id")
          .in("id", ids),
        supabase.rpc("summary_queue_info", { p_outputs: ids }),
      ]);
      if (cancelled) return;
      if (outputs) {
        const byMaterial = new Map(outputs.map((o) => [o.material_id, o]));
        setItems((prev) =>
          prev.map((m) => {
            const o = byMaterial.get(m.id);
            return o && o.id === m.summary?.id ? { ...m, summary: o } : m;
          }),
        );
      }
      if (info) setQueue((prev) => new Map([...prev, ...info.map((q) => [q.ai_output_id, q] as const)]));
      setNow(Date.now());
    }
    const timer = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [supabase, waitingKey]);

  async function upload(file: File) {
    setError(null);
    if (file.type !== "application/pdf") return setError(t.onlyPdf);
    if (file.size > MAX_BYTES) return setError(t.tooBig);

    setUploading({ name: file.name, size: file.size });
    try {
      const id = crypto.randomUUID();
      const path = `${subjectId}/${id}/${safeName(file.name)}`;
      const title = file.name.replace(/\.pdf$/i, "");

      const { data: material, error: insertErr } = await supabase
        .from("materials")
        .insert({
          id,
          topic_id: topicId,
          subject_id: subjectId,
          kind: "pdf",
          title,
          storage_path: path,
          mime_type: file.type,
          size_bytes: file.size,
        })
        .select("id, title, kind, status, error, page_count, size_bytes, storage_path, created_at")
        .single();
      if (insertErr) throw insertErr;

      const { error: uploadErr } = await supabase.storage
        .from("materials")
        .upload(path, file, { contentType: "application/pdf" });
      if (uploadErr) {
        await supabase.from("materials").delete().eq("id", id);
        throw uploadErr;
      }

      const { data: outputId, error: rpcErr } = await supabase.rpc("request_material_summary", {
        p_material: id,
      });
      if (rpcErr) throw rpcErr;

      const created = new Date().toISOString();
      setItems((prev) => [
        {
          ...material,
          summary: {
            id: outputId,
            kind: "summary",
            status: "pending",
            content: {},
            error: null,
            owner_id: userId,
            cost_usd: null,
            created_at: created,
            updated_at: created,
          },
        },
        ...prev,
      ]);
      setNow(Date.now());
      void kick();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.uploadFailed);
    } finally {
      setUploading(null);
    }
  }

  async function summarize(m: MaterialWithSummary) {
    setError(null);
    const { error: rpcErr } =
      m.summary?.status === "failed"
        ? await supabase.rpc("retry_material_summary", { p_output: m.summary.id })
        : await supabase.rpc("request_material_summary", { p_material: m.id });
    if (rpcErr) return setError(rpcErr.message);
    if (m.summary) {
      const summary = m.summary;
      const updated = new Date().toISOString();
      setItems((prev) =>
        prev.map((x) => (x.id === m.id ? { ...x, summary: { ...summary, status: "pending", error: null, updated_at: updated } } : x)),
      );
    }
    void kick();
  }

  async function remove(m: MaterialWithSummary, storagePath: string | null): Promise<string | null> {
    if (storagePath) {
      const { error: rmErr } = await supabase.storage.from("materials").remove([storagePath]);
      if (rmErr) return t.deleteFileFailed(rmErr.message);
    }
    const { error: delErr } = await supabase.from("materials").delete().eq("id", m.id);
    if (delErr) return t.deleteFailed(delErr.message);
    setItems((prev) => prev.filter((x) => x.id !== m.id));
    return null;
  }

  const [dragging, setDragging] = useState(false);
  const readyItems = items.filter((m) => m.summary?.status === "ready");
  const current = readyItems.find((m) => m.id === selected) ?? readyItems[0] ?? null;

  function select(id: string) {
    setSelected(id);
    if (window.matchMedia("(max-width: 1279px)").matches) {
      requestAnimationFrame(() => document.getElementById("lectura")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  const dropzone = (
    <label
      data-tour="upload"
      onDragOver={(e) => {
        if (uploading) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && !uploading) void upload(file);
      }}
      className={`relative flex flex-col items-center gap-3 rounded-[22px] border-[1.5px] border-dashed text-center transition-colors ${
        items.length === 0 ? "px-6 py-12" : "px-5 py-6"
      } ${
        uploading
          ? "cursor-wait border-line-strong bg-surface"
          : dragging
            ? "cursor-copy border-accent bg-accent-soft"
            : "cursor-pointer border-line-strong hover:border-accent hover:bg-surface"
      } has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent`}
    >
      {items.length === 0 && !uploading ? (
        <UploadIllustration />
      ) : (
        <span className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-accent-text">
          {uploading ? <Spinner className="size-5" /> : <UploadIcon size={20} />}
        </span>
      )}
      {uploading ? (
        <span className="flex w-full min-w-0 flex-col items-center gap-2">
          <span className="max-w-full truncate font-medium">{t.uploading(uploading.name)}</span>
          <span className="text-[13px] text-muted">{formatMb(uploading.size)} · {t.dontClose}</span>
          <span className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-hover">
            <span className="block h-full w-1/3 animate-[kora-indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-accent" />
          </span>
        </span>
      ) : (
        <>
          <span className="flex flex-col gap-1">
            <span className={items.length === 0 ? "font-display text-[24px] leading-tight" : "font-medium"}>
              {dragging ? t.dropToUpload : items.length === 0 ? t.uploadFirst : t.dragAnother}
            </span>
            <span className="text-[13px] text-muted">{t.limits}</span>
          </span>
          <span
            className={buttonStyles({
              variant: items.length === 0 ? "primary" : "secondary",
              size: "sm",
              className: "pointer-events-none mt-1",
            })}
          >
            {t.chooseFile}
          </span>
        </>
      )}
      <input
        type="file"
        accept="application/pdf"
        className="sr-only"
        disabled={!!uploading}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
    </label>
  );

  const errorAlert = error && (
    <Alert
      title={t.errorTitle}
      action={
        <Button size="sm" variant="secondary" onClick={() => setError(null)}>
          {dict.common.gotIt}
        </Button>
      }
    >
      {error}
    </Alert>
  );

  if (items.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        {errorAlert}
        {dropzone}
      </section>
    );
  }

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[380px_minmax(0,1fr)]">
      <section aria-labelledby="pdfs" className="flex flex-col gap-4">
        <h2 id="pdfs" className="flex items-baseline gap-2 font-display text-[22px]">
          {t.heading} <span className="font-sans text-sm text-muted">{items.length}</span>
        </h2>
        {errorAlert}
        <ul className="flex flex-col gap-3">
          {items.map((m) => (
            <MaterialCard
              key={m.id}
              material={m}
              info={m.summary ? queue.get(m.summary.id) : undefined}
              mode={mode}
              now={now}
              t={t}
              selected={current?.id === m.id}
              onSelect={() => select(m.id)}
              onSummarize={() => void summarize(m)}
              onKick={() => void kick()}
              onRemove={() => remove(m, m.storage_path)}
            />
          ))}
        </ul>
        {dropzone}
      </section>

      <section
        id="lectura"
        aria-label={t.readingLabel}
        className="scroll-mt-6 rounded-[28px] border border-line bg-surface px-6 py-7 sm:px-10 sm:py-9"
      >
        {current && (current.summary?.content as SummaryContent | null)?.summary ? (
          <div className="flex flex-col gap-6">
            <p className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
              <FileIcon size={16} className="shrink-0" />
              <span className="truncate">{current.title}</span>
              {current.page_count ? <span className="shrink-0">· {dict.count.pages(current.page_count)}</span> : null}
            </p>
            <SummaryView
              key={current.id}
              content={current.summary!.content as SummaryContent}
              initialTab={current.id === initialPdf ? initialView : "resumen"}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <NotesIllustration label={t.waitingIllustration} />
            <h2 className="font-display text-[26px] leading-tight">{t.waitingTitle}</h2>
            <p className="max-w-sm text-[15px] text-muted">
              {t.waitingBody}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function MaterialCard({
  material: m,
  info,
  mode,
  now,
  t,
  selected,
  onSelect,
  onSummarize,
  onKick,
  onRemove,
}: {
  material: MaterialWithSummary;
  info: QueueInfo | undefined;
  mode: SummaryMode;
  now: number;
  t: MaterialsText;
  selected: boolean;
  onSelect: () => void;
  onSummarize: () => void;
  onKick: () => void;
  onRemove: () => Promise<string | null>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const s = m.summary;
  const step = !s ? 0 : s.status === "pending" ? 1 : s.status === "processing" ? 2 : s.status === "ready" ? 3 : -1;
  const ready = s?.status === "ready";
  const dict = useT();
  const meta = [m.page_count ? dict.count.pages(m.page_count) : null, m.size_bytes ? formatMb(m.size_bytes) : null]
    .filter(Boolean)
    .join(" · ");

  const statusLabel = !s
    ? t.notSummarized
    : ready
      ? selected
        ? t.readingNow
        : t.summaryReady
      : s.status === "failed"
        ? t.summaryFailed
        : s.status === "processing"
          ? t.summarizing
          : t.queued;
  const icon = (
    <span
      className={`flex size-11 shrink-0 items-center justify-center rounded-[14px] text-[11px] font-bold tracking-wide ${
        selected ? "bg-accent text-accent-fg" : ready ? "bg-quote text-accent-text" : "bg-hover text-muted"
      }`}
    >
      PDF
    </span>
  );
  const text = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-medium">{m.title}</span>
      <span className="truncate text-[13px] text-muted">
        {statusLabel}
        {meta ? ` · ${meta}` : ""}
      </span>
    </span>
  );

  return (
    <li
      className={`flex flex-col gap-4 rounded-[22px] border bg-surface p-3 pr-2 transition-colors ${
        selected ? "border-accent" : "border-line"
      }`}
    >
      <div className="flex items-center gap-2">
        {ready ? (
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 text-left transition-colors hover:bg-hover"
          >
            {icon}
            {text}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3 p-1">
            {icon}
            {text}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {!s && (
            <Button size="sm" variant="primary" onClick={onSummarize}>
              {t.summarize}
            </Button>
          )}
          <ActionsMenu
            label={t.optionsFor(m.title)}
            items={[
              {
                label: t.deletePdf,
                icon: <TrashIcon size={16} />,
                danger: true,
                onSelect: () => {
                  setRemoveError(null);
                  setConfirming(true);
                },
              },
            ]}
          />
        </div>
      </div>

      {s && !ready && (
        <div className="flex flex-col gap-3 px-1 pb-1">
          {step >= 0 && (
            <Steps
              current={step}
              t={t}
              queuedLabel={info && info.attempts > 0 && info.job_status === "queued" ? t.retrying : t.queued}
            />
          )}
          <StatusDetail summary={s} info={info} mode={mode} now={now} t={t} onKick={onKick} onRetry={onSummarize} />
        </div>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={dict.common.deleteTitle(m.title)}
        description={t.deletePdfWarning}
      >
        {removeError && <p role="alert" className="text-sm text-danger-text">{removeError}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            {dict.common.cancel}
          </Button>
          <Button
            variant="danger"
            loading={removing}
            loadingText={dict.common.deleting}
            onClick={async () => {
              setRemoving(true);
              const err = await onRemove();
              setRemoving(false);
              if (err) setRemoveError(err);
              else setConfirming(false);
            }}
          >
            {dict.common.confirmDelete}
          </Button>
        </div>
      </Dialog>
    </li>
  );
}

function Steps({ current, queuedLabel, t }: { current: number; queuedLabel: string; t: MaterialsText }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label={t.progressLabel}>
      {t.steps.map((step, i) => {
        const label = i === 1 ? queuedLabel : step;
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} className="flex flex-col gap-1.5">
            <span
              className={`h-1.5 rounded-full ${done ? "bg-accent" : active ? "animate-pulse bg-accent/60" : "bg-line"}`}
              aria-hidden="true"
            />
            <span className={`text-xs ${done || active ? "text-fg" : "text-faint"}`}>
              {label}
              <span className="sr-only">{done ? t.stepDone : active ? t.stepActive : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StatusDetail({
  summary: s,
  info,
  mode,
  now,
  t,
  onKick,
  onRetry,
}: {
  summary: Output;
  info: QueueInfo | undefined;
  mode: SummaryMode;
  now: number;
  t: MaterialsText;
  onKick: () => void;
  onRetry: () => void;
}) {
  const common = useT().common;
  if (s.status === "failed") {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm">
        <span className="min-w-[220px] flex-1">
          {t.failedSaved(friendlyError(s.error, t).replace(/\.$/, ""))}
        </span>
        <Button size="sm" variant="primary" onClick={onRetry}>
          {common.retry}
        </Button>
      </div>
    );
  }

  const since = Date.parse(s.updated_at || s.created_at);
  const elapsed = Math.max(0, now - since);

  if (s.status === "processing") {
    return (
      <p className="text-[13px] text-muted">
        {t.processing(t.ago(Math.floor(elapsed / 60_000)))}
      </p>
    );
  }

  // pending
  const retrying = info && info.attempts > 0 && info.job_status === "queued";
  const slow = !retrying && elapsed > SLOW_MS[mode];
  return (
    <div className="flex flex-col gap-2.5 text-[13px] text-muted">
      {retrying ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-[220px] flex-1">
            {t.attemptFailed(info.attempts, info.max_attempts, friendlyError(info.last_error, t))}{" "}
            {Date.parse(info.run_after) > now
              ? t.until(Math.ceil((Date.parse(info.run_after) - now) / 1000))
              : mode === "instant"
                ? t.retryInSeconds
                : t.retryOnCron}
            .
          </span>
          {mode === "instant" && Date.parse(info.run_after) <= now && (
            <Button size="sm" variant="secondary" onClick={onKick}>
              {t.retryNow}
            </Button>
          )}
        </div>
      ) : (
        <p>
          {t.queuedFor(t.ago(Math.floor(elapsed / 60_000)))}
          {info && info.ahead > 0 ? ` · ${t.ahead(info.ahead)}` : ""}.{" "}
          {mode === "instant" ? t.startsSoon : t.cronHint}
        </p>
      )}
      {slow && (
        <Alert
          tone="warn"
          action={
            mode === "instant" ? (
              <Button size="sm" variant="secondary" onClick={onKick}>
                {t.processNow}
              </Button>
            ) : undefined
          }
        >
          {t.slow}
        </Alert>
      )}
    </div>
  );
}

/**
 * Mensaje entendible para un error del resumidor. Los errores vienen del worker
 * o de la API de IA (en español o en inglés); se traducen los conocidos.
 */
function friendlyError(raw: string | null | undefined, t: MaterialsText): string {
  const e = t.errors;
  if (!raw) return e.unexpected;
  if (/API key not valid|API_KEY_INVALID/i.test(raw)) return e.badKey;
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) return e.overloaded;
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(raw)) return e.quota;
  if (/No se pudo leer el PDF/i.test(raw)) return e.unreadable;
  if (/no tiene texto para resumir/i.test(raw)) return e.empty;
  if (/solo se pueden resumir PDFs/i.test(raw)) return e.onlyPdf;
  if (/supera los 50 MB/i.test(raw)) return t.tooBig.replace(/\.$/, "");
  const pages = raw.match(/tiene (\d+) páginas; el máximo es (\d+)/);
  if (pages) return e.tooManyPages(Number(pages[1]), Number(pages[2]));
  // Errores de la API en JSON: quedarse con el mensaje.
  const msg = raw.match(/"message"\s*:\s*"([^"]+)"/)?.[1] ?? raw;
  return msg.length > 160 ? `${msg.slice(0, 160)}…` : msg;
}

function formatMb(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function safeName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(-100);
  return clean || "archivo.pdf";
}
