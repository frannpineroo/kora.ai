"use client";

import type { Database } from "@kora/supabase";
import { useEffect, useMemo, useState } from "react";
import { SummaryView, type SummaryContent } from "@/components/summary-view";
import { createClient } from "@/lib/supabase/client";

type Material = Pick<
  Database["public"]["Tables"]["materials"]["Row"],
  "id" | "title" | "kind" | "status" | "error" | "page_count" | "created_at"
>;
type Output = Pick<
  Database["public"]["Tables"]["ai_outputs"]["Row"],
  "id" | "kind" | "status" | "content" | "error" | "owner_id" | "cost_usd" | "created_at"
>;
export type MaterialWithSummary = Material & { summary: Output | null };

const MAX_BYTES = 50 * 1024 * 1024;

const STATUS_LABEL: Record<Output["status"], string> = {
  pending: "En cola",
  processing: "Resumiendo…",
  ready: "Listo",
  failed: "Error",
};

export function TopicMaterials({
  topicId,
  subjectId,
  userId,
  initial,
}: {
  topicId: string;
  subjectId: string;
  userId: string;
  initial: MaterialWithSummary[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  // Estado en vivo: cambios en los materiales del tema y en mis resúmenes.
  useEffect(() => {
    const channel = supabase
      .channel(`topic-${topicId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "materials", filter: `topic_id=eq.${topicId}` },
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
          setItems((prev) =>
            prev.map((m) => (m.id === row.material_id ? { ...m, summary: row } : m)),
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, topicId, userId]);

  async function upload(file: File) {
    setError(null);
    if (file.type !== "application/pdf") return setError("Por ahora solo se pueden subir PDFs.");
    if (file.size > MAX_BYTES) return setError("El PDF supera los 50 MB.");

    setUploading(true);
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
        .select("id, title, kind, status, error, page_count, created_at")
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
            created_at: new Date().toISOString(),
          },
        },
        ...prev,
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el PDF.");
    } finally {
      setUploading(false);
    }
  }

  async function summarize(m: MaterialWithSummary) {
    setError(null);
    const { error: rpcErr } =
      m.summary?.status === "failed"
        ? await supabase.rpc("retry_material_summary", { p_output: m.summary.id })
        : await supabase.rpc("request_material_summary", { p_material: m.id });
    if (rpcErr) setError(rpcErr.message);
  }

  return (
    <section className="flex flex-col gap-6">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-black/20 p-8 text-center hover:bg-black/[.03] dark:border-white/25 dark:hover:bg-white/[.04]">
        <span className="font-medium">{uploading ? "Subiendo…" : "Subí un PDF para resumirlo"}</span>
        <span className="text-sm text-zinc-500">Hasta 50 MB y 600 páginas</span>
        <input
          type="file"
          accept="application/pdf"
          className="sr-only"
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </label>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">Todavía no hay materiales en este tema.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((m) => {
            const s = m.summary;
            const content = s?.content as SummaryContent | null;
            return (
              <li key={m.id} className="rounded-xl border border-black/10 p-4 dark:border-white/15">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{m.title}</p>
                    <p className="text-sm text-zinc-500">
                      {m.page_count ? `${m.page_count} páginas · ` : ""}
                      {s ? STATUS_LABEL[s.status] : "Sin resumen"}
                    </p>
                  </div>
                  {s?.status === "ready" ? (
                    <button
                      className="shrink-0 rounded-lg border border-black/10 px-3 py-1.5 text-sm dark:border-white/15"
                      onClick={() => setOpen(open === m.id ? null : m.id)}
                    >
                      {open === m.id ? "Ocultar" : "Ver resumen"}
                    </button>
                  ) : !s || s.status === "failed" ? (
                    <button
                      className="shrink-0 rounded-lg border border-black/10 px-3 py-1.5 text-sm dark:border-white/15"
                      onClick={() => void summarize(m)}
                    >
                      {s ? "Reintentar" : "Resumir"}
                    </button>
                  ) : null}
                </div>
                {s?.status === "failed" && (
                  <p className="mt-2 text-sm text-red-600">{s.error ?? m.error ?? "No se pudo resumir."}</p>
                )}
                {open === m.id && content?.summary && <SummaryView content={content} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function safeName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(-100);
  return clean || "archivo.pdf";
}
