"use client";

import type { Database } from "@kora/supabase";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SummaryView, type SummaryContent } from "@/components/summary-view";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Badge, Spinner } from "@/components/ui/feedback";
import { TrashIcon, UploadIcon } from "@/components/ui/icons";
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
}: {
  topicId: string;
  subjectId: string;
  userId: string;
  initial: MaterialWithSummary[];
  initialQueue: QueueInfo[];
  mode: SummaryMode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [queue, setQueue] = useState(() => new Map(initialQueue.map((q) => [q.ai_output_id, q])));
  const [uploading, setUploading] = useState<{ name: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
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

  return (
    <section className="flex flex-col gap-7">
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
        className={`relative flex flex-col gap-4 rounded-2xl border-[1.5px] border-dashed px-5 py-5 transition-colors sm:flex-row sm:items-center sm:gap-5 sm:px-6 ${
          uploading
            ? "cursor-wait border-line-strong bg-surface"
            : dragging
              ? "cursor-copy border-accent bg-accent-soft"
              : "cursor-pointer border-line-strong bg-surface hover:border-faint hover:bg-subtle"
        } has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent`}
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-accent-text">
          {uploading ? <Spinner className="size-5" /> : <UploadIcon size={24} />}
        </span>
        {uploading ? (
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="truncate font-semibold">Subiendo {uploading.name}…</span>
            <span className="text-[13px] text-muted">{formatMb(uploading.size)} · no cierres esta pestaña</span>
            <span className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-hover">
              <span className="block h-full w-1/3 animate-[kora-indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-accent" />
            </span>
          </span>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{dragging ? "Soltalo para subirlo" : "Arrastrá un PDF acá o elegilo de tu compu"}</span>
              <span className="text-[13px] text-muted">Hasta 50 MB y 600 páginas. El resumen se arma solo.</span>
            </span>
            <span className={buttonStyles({ variant: "secondary", size: "sm", className: "pointer-events-none self-start sm:self-auto" })}>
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

      {error && (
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
      )}

      {items.length === 0 ? (
        !uploading && (
          <p className="text-center text-sm text-muted">
            Todavía no hay PDFs en este tema. Subí el primero y en un par de minutos tenés el resumen.
          </p>
        )
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">PDFs · {items.length}</h2>
          <ul className="flex flex-col gap-3">
            {items.map((m) => (
              <MaterialCard
                key={m.id}
                material={m}
                info={m.summary ? queue.get(m.summary.id) : undefined}
                mode={mode}
                now={now}
                open={open === m.id}
                onToggle={() => setOpen(open === m.id ? null : m.id)}
                onSummarize={() => void summarize(m)}
                onKick={() => void kick()}
                onRemove={() => remove(m, m.storage_path)}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function MaterialCard({
  material: m,
  info,
  mode,
  now,
  open,
  onToggle,
  onSummarize,
  onKick,
  onRemove,
}: {
  material: MaterialWithSummary;
  info: QueueInfo | undefined;
  mode: SummaryMode;
  now: number;
  open: boolean;
  onToggle: () => void;
  onSummarize: () => void;
  onKick: () => void;
  onRemove: () => Promise<string | null>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const s = m.summary;
  const content = s?.content as SummaryContent | null;
  const step = !s ? 0 : s.status === "pending" ? 1 : s.status === "processing" ? 2 : s.status === "ready" ? 3 : -1;
  const ready = s?.status === "ready";
  const meta = [m.page_count ? `${m.page_count} páginas` : null, m.size_bytes ? formatMb(m.size_bytes) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:px-5">
      <div className="flex items-center gap-3 sm:gap-4">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold ${
            ready ? "bg-accent-soft text-accent-text" : "bg-hover text-muted"
          }`}
        >
          PDF
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{m.title}</p>
          {meta && <p className="text-[13px] text-muted">{meta}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {ready ? (
            <Button size="sm" variant={open ? "secondary" : "primary"} onClick={onToggle} aria-expanded={open}>
              {open ? "Ocultar resumen" : "Ver resumen"}
            </Button>
          ) : !s ? (
            <Button size="sm" variant="primary" onClick={onSummarize}>
              Resumir
            </Button>
          ) : s.status === "failed" ? (
            <Badge tone="danger">No se pudo resumir</Badge>
          ) : s.status === "processing" ? (
            <Badge tone="info">
              <Spinner className="size-3" />
              Resumiendo
            </Badge>
          ) : (
            <Badge>
              <span className="size-1.5 rounded-full bg-current" />
              En cola
            </Badge>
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
        <div className="flex flex-col gap-2.5">
          {step >= 0 && <Steps current={step} />}
          <StatusDetail summary={s} info={info} mode={mode} now={now} onKick={onKick} onRetry={onSummarize} />
        </div>
      )}

      {open && content?.summary && <SummaryView content={content} />}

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

function Steps({ current }: { current: number }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Progreso del resumen">
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex flex-col gap-1.5">
            <span
              className={`h-1 rounded-full ${done ? "bg-accent" : active ? "animate-pulse bg-info" : "bg-line"}`}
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
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm">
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
  const slow = elapsed > SLOW_MS[mode];
  return (
    <div className="flex flex-col gap-2.5 text-[13px] text-muted">
      {retrying ? (
        <p>
          Falló el intento {info.attempts} de {info.max_attempts} ({friendlyError(info.last_error).toLowerCase()}). Se
          reintenta solo {untilText(Date.parse(info.run_after) - now)}.
        </p>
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
  if (ms <= 0) return "en cuanto pase el resumidor";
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
