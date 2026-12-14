"use client";

import type { Database } from "@kora/supabase";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SummaryView, type SummaryContent } from "@/components/summary-view";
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

  async function remove(m: MaterialWithSummary, storagePath: string | null) {
    setError(null);
    if (storagePath) {
      const { error: rmErr } = await supabase.storage.from("materials").remove([storagePath]);
      if (rmErr) return setError(`No se pudo borrar el archivo: ${rmErr.message}`);
    }
    const { error: delErr } = await supabase.from("materials").delete().eq("id", m.id);
    if (delErr) return setError(`No se pudo borrar: ${delErr.message}`);
    setItems((prev) => prev.filter((x) => x.id !== m.id));
  }

  return (
    <section className="flex flex-col gap-6">
      <label
        className={`flex flex-col items-center gap-2 rounded-xl border border-dashed border-black/20 p-8 text-center dark:border-white/25 ${
          uploading ? "cursor-wait opacity-70" : "cursor-pointer hover:bg-black/[.03] dark:hover:bg-white/[.04]"
        }`}
      >
        {uploading ? (
          <>
            <span className="font-medium">Subiendo {uploading.name}…</span>
            <span className="text-sm text-zinc-500">{formatMb(uploading.size)} · no cierres esta pestaña</span>
            <span className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
              <span className="block h-full w-1/3 animate-[kora-indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-zinc-900 dark:bg-white" />
            </span>
          </>
        ) : (
          <>
            <span className="font-medium">Subí un PDF para resumirlo</span>
            <span className="text-sm text-zinc-500">Hasta 50 MB y 600 páginas</span>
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
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">Todavía no hay materiales en este tema.</p>
      ) : (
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
  onRemove: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const s = m.summary;
  const content = s?.content as SummaryContent | null;
  const step = !s ? 0 : s.status === "pending" ? 1 : s.status === "processing" ? 2 : s.status === "ready" ? 3 : -1;

  const button =
    "shrink-0 rounded-lg border border-black/10 px-3 py-1.5 text-sm hover:bg-black/[.04] disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/[.06]";

  return (
    <li className="rounded-xl border border-black/10 p-4 dark:border-white/15">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate font-medium">{m.title}</p>
          <p className="text-sm text-zinc-500">
            {[m.page_count ? `${m.page_count} páginas` : null, m.size_bytes ? formatMb(m.size_bytes) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {s?.status === "ready" ? (
            <button className={button} onClick={onToggle}>
              {open ? "Ocultar" : "Ver resumen"}
            </button>
          ) : !s || s.status === "failed" ? (
            <button className={button} onClick={onSummarize}>
              {s ? "Reintentar" : "Resumir"}
            </button>
          ) : null}
          <button className={button} onClick={() => setConfirming(true)} aria-label={`Borrar ${m.title}`}>
            Borrar
          </button>
        </div>
      </div>

      {s && s.status !== "ready" && (
        <div className="mt-3 flex flex-col gap-2">
          {step >= 0 && (
            <Steps
              current={step}
              queuedLabel={info && info.attempts > 0 && info.job_status === "queued" ? "Reintentando" : "En cola"}
            />
          )}
          <StatusDetail summary={s} info={info} mode={mode} now={now} onKick={onKick} />
        </div>
      )}

      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3 text-sm dark:bg-red-950/40">
          <span>¿Borrar este PDF y su resumen?</span>
          <button
            disabled={removing}
            className="rounded-lg bg-red-600 px-3 py-1 font-medium text-white disabled:opacity-60"
            onClick={async () => {
              setRemoving(true);
              await onRemove();
              setRemoving(false);
              setConfirming(false);
            }}
          >
            {removing ? "Borrando…" : "Sí, borrar"}
          </button>
          <button className={button} onClick={() => setConfirming(false)}>
            Cancelar
          </button>
        </div>
      )}

      {open && content?.summary && <SummaryView content={content} />}
    </li>
  );
}

function Steps({ current, queuedLabel }: { current: number; queuedLabel: string }) {
  return (
    <ol className="flex items-center gap-2 text-xs">
      {STEPS.map((step, i) => {
        const label = i === 1 ? queuedLabel : step;
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 ${
                done
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                  : active
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                    : "bg-black/5 text-zinc-500 dark:bg-white/10"
              }`}
            >
              {done ? "✓" : active ? <span className="size-1.5 animate-pulse rounded-full bg-current" /> : null}
              {label}
            </span>
            {i < STEPS.length - 1 && <span className="h-px w-3 bg-black/15 dark:bg-white/20" />}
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
}: {
  summary: Output;
  info: QueueInfo | undefined;
  mode: SummaryMode;
  now: number;
  onKick: () => void;
}) {
  if (s.status === "failed") {
    return <p className="text-sm text-red-600">No se pudo resumir: {friendlyError(s.error)}</p>;
  }

  const since = Date.parse(s.updated_at || s.created_at);
  const elapsed = Math.max(0, now - since);

  if (s.status === "processing") {
    return (
      <p className="text-sm text-zinc-500">
        Leyendo el PDF y armando el resumen, empezó {ago(elapsed)}. Suele tardar entre 1 y 3 minutos.
      </p>
    );
  }

  // pending
  const retrying = info && info.attempts > 0 && info.job_status === "queued";
  const slow = !retrying && elapsed > SLOW_MS[mode];
  return (
    <div className="flex flex-col gap-2 text-sm text-zinc-500">
      {retrying ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            El intento {info.attempts} de {info.max_attempts} no salió ({friendlyError(info.last_error)}). El PDF está
            guardado y se reintenta solo{" "}
            {Date.parse(info.run_after) > now
              ? untilText(Date.parse(info.run_after) - now)
              : mode === "instant"
                ? "en unos segundos"
                : "cuando pase el resumidor automático (cada 5 a 15 minutos)"}
            .
          </span>
          {mode === "instant" && Date.parse(info.run_after) <= now && (
            <button className="rounded-lg border border-black/10 px-3 py-1 dark:border-white/15" onClick={onKick}>
              Reintentar ahora
            </button>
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
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span>Está tardando más de lo normal. El PDF está guardado bien; el resumen todavía no arrancó.</span>
          {mode === "instant" && (
            <button
              className="rounded-lg border border-amber-300 px-3 py-1 dark:border-amber-800"
              onClick={onKick}
            >
              Procesar ahora
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function friendlyError(raw: string | null | undefined): string {
  if (!raw) return "error desconocido";
  if (/API key not valid|API_KEY_INVALID/i.test(raw)) return "la clave de la IA no es válida";
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) return "el servicio de IA estaba saturado";
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(raw)) return "se alcanzó el límite del plan gratis de IA";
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
