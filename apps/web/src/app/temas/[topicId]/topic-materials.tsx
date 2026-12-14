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
import type { SummaryMode } from "@/lib/summaries";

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

const STEPS = ["Subido", "En cola", "Resumiendo", "Listo"] as const;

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
    if (file.type !== "application/pdf") return setError("Por ahora solo se pueden subir PDFs.");
    if (file.size > MAX_BYTES) return setError("El PDF supera los 50 MB.");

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
      setError(e instanceof Error ? e.message : "No se pudo subir el PDF.");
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
      if (rmErr) return `No se pudo borrar el archivo: ${rmErr.message}`;
    }
    const { error: delErr } = await supabase.from("materials").delete().eq("id", m.id);
    if (delErr) return `No se pudo borrar: ${delErr.message}`;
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
          <span className="max-w-full truncate font-medium">Subiendo {uploading.name}…</span>
          <span className="text-[13px] text-muted">{formatMb(uploading.size)} · no cierres esta pestaña</span>
          <span className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-hover">
            <span className="block h-full w-1/3 animate-[kora-indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-accent" />
          </span>
        </span>
      ) : (
        <>
          <span className="flex flex-col gap-1">
            <span className={items.length === 0 ? "font-display text-[24px] leading-tight" : "font-medium"}>
              {dragging ? "Soltalo para subirlo" : items.length === 0 ? "Subí el primer PDF de este tema" : "Arrastrá otro PDF acá"}
            </span>
            <span className="text-[13px] text-muted">Hasta 50 MB y 600 páginas. El resumen se arma solo.</span>
          </span>
          <span
            className={buttonStyles({
              variant: items.length === 0 ? "primary" : "secondary",
              size: "sm",
              className: "pointer-events-none mt-1",
            })}
          >
            Elegir archivo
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
      title="No se pudo completar"
      action={
        <Button size="sm" variant="secondary" onClick={() => setError(null)}>
          Entendido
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
          PDFs <span className="font-sans text-sm text-muted">{items.length}</span>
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
        aria-label="Lectura del resumen"
        className="scroll-mt-6 rounded-[28px] border border-line bg-surface px-6 py-7 sm:px-10 sm:py-9"
      >
        {current && (current.summary?.content as SummaryContent | null)?.summary ? (
          <div className="flex flex-col gap-6">
            <p className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
              <FileIcon size={16} className="shrink-0" />
              <span className="truncate">{current.title}</span>
              {current.page_count ? <span className="shrink-0">· {current.page_count} páginas</span> : null}
            </p>
            <SummaryView
              key={current.id}
              content={current.summary!.content as SummaryContent}
              initialTab={current.id === initialPdf ? initialView : "resumen"}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <NotesIllustration label="Hoja de apuntes esperando su resumen" />
            <h2 className="font-display text-[26px] leading-tight">Tu resumen va a aparecer acá</h2>
            <p className="max-w-sm text-[15px] text-muted">
              Mientras kora lee el PDF podés seguir navegando. Cuando esté listo, lo leés en esta columna.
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
  const meta = [m.page_count ? `${m.page_count} páginas` : null, m.size_bytes ? formatMb(m.size_bytes) : null]
    .filter(Boolean)
    .join(" · ");

  const statusLabel = !s
    ? "Sin resumir"
    : ready
      ? selected
        ? "Leyendo ahora"
        : "Resumen listo"
      : s.status === "failed"
        ? "No se pudo resumir"
        : s.status === "processing"
          ? "Resumiendo…"
          : "En cola";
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
              Resumir
            </Button>
          )}
          <ActionsMenu
            label={`Opciones de ${m.title}`}
            items={[
              {
                label: "Borrar PDF",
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
              queuedLabel={info && info.attempts > 0 && info.job_status === "queued" ? "Reintentando" : "En cola"}
            />
          )}
          <StatusDetail summary={s} info={info} mode={mode} now={now} onKick={onKick} onRetry={onSummarize} />
        </div>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`¿Borrar “${m.title}”?`}
        description="Se borran el PDF y su resumen. No se puede deshacer."
      >
        {removeError && <p role="alert" className="text-sm text-danger-text">{removeError}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            loading={removing}
            loadingText="Borrando…"
            onClick={async () => {
              setRemoving(true);
              const err = await onRemove();
              setRemoving(false);
              if (err) setRemoveError(err);
              else setConfirming(false);
            }}
          >
            Sí, borrar
          </Button>
        </div>
      </Dialog>
    </li>
  );
}

function Steps({ current, queuedLabel }: { current: number; queuedLabel: string }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Progreso del resumen">
      {STEPS.map((step, i) => {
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
              <span className="sr-only">{done ? " (hecho)" : active ? " (en curso)" : ""}</span>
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
  onKick,
  onRetry,
}: {
  summary: Output;
  info: QueueInfo | undefined;
  mode: SummaryMode;
  now: number;
  onKick: () => void;
  onRetry: () => void;
}) {
  if (s.status === "failed") {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm">
        <span className="min-w-[220px] flex-1">
          {friendlyError(s.error).replace(/\.$/, "")}. Tu PDF quedó guardado.
        </span>
        <Button size="sm" variant="primary" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  }

  const since = Date.parse(s.updated_at || s.created_at);
  const elapsed = Math.max(0, now - since);

  if (s.status === "processing") {
    return (
      <p className="text-[13px] text-muted">
        Leyendo el PDF y armando el resumen, empezó {ago(elapsed)}. Suele tardar entre 1 y 3 minutos; podés seguir
        navegando.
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
            El intento {info.attempts} de {info.max_attempts} no salió ({friendlyError(info.last_error).toLowerCase()}).
            El PDF está guardado y se reintenta solo{" "}
            {Date.parse(info.run_after) > now
              ? untilText(Date.parse(info.run_after) - now)
              : mode === "instant"
                ? "en unos segundos"
                : "cuando pase el resumidor automático (cada 5 a 15 minutos)"}
            .
          </span>
          {mode === "instant" && Date.parse(info.run_after) <= now && (
            <Button size="sm" variant="secondary" onClick={onKick}>
              Reintentar ahora
            </Button>
          )}
        </div>
      ) : (
        <p>
          En cola {ago(elapsed)}
          {info && info.ahead > 0 ? ` · ${info.ahead === 1 ? "hay 1 resumen antes" : `hay ${info.ahead} resúmenes antes`}` : ""}.{" "}
          {mode === "instant"
            ? "Debería empezar en segundos."
            : "El resumidor automático pasa cada 5 a 15 minutos; no hace falta quedarse en la página."}
        </p>
      )}
      {slow && (
        <Alert
          tone="warn"
          action={
            mode === "instant" ? (
              <Button size="sm" variant="secondary" onClick={onKick}>
                Procesar ahora
              </Button>
            ) : undefined
          }
        >
          Está tardando más de lo normal. El PDF está guardado bien; el resumen todavía no arrancó.
        </Alert>
      )}
    </div>
  );
}

function friendlyError(raw: string | null | undefined): string {
  if (!raw) return "Hubo un error inesperado";
  if (/API key not valid|API_KEY_INVALID/i.test(raw)) return "La clave de la IA no es válida";
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) return "El servicio de IA estaba saturado";
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(raw)) return "Se alcanzó el límite del plan gratis de IA";
  // Errores de la API en JSON: quedarse con el mensaje.
  const msg = raw.match(/"message"\s*:\s*"([^"]+)"/)?.[1] ?? raw;
  return msg.length > 160 ? `${msg.slice(0, 160)}…` : msg;
}

function ago(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "hace menos de un minuto";
  if (min === 1) return "hace 1 minuto";
  if (min < 60) return `hace ${min} minutos`;
  const h = Math.floor(min / 60);
  return h === 1 ? "hace 1 hora" : `hace ${h} horas`;
}

function untilText(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return s < 60 ? `en ${s} segundos` : `en ${Math.ceil(s / 60)} minutos`;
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
