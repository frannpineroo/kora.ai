"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { getNeighborChunk, getSourceContext, type SourceContext } from "@/app/consultas/actions";
import { Skeleton } from "@/components/ui/feedback";
import { CloseIcon } from "@/components/ui/icons";
import type { AnswerStatus, CitationSource } from "@/lib/tutor-types";

/**
 * Panel de fuentes: los fragmentos de tus PDFs que usó una respuesta.
 * Tocar uno (o un chip "pág. 9" en la respuesta) lo abre en contexto, con el texto citado resaltado.
 */
export function SourcesPanel({
  sources,
  status,
  searching,
  openChunk,
  onOpenChunk,
  onClose,
}: {
  sources: CitationSource[];
  status?: AnswerStatus;
  /** Mientras kora busca o escribe. */
  searching?: boolean;
  openChunk: number | null;
  onOpenChunk: (chunkId: number | null) => void;
  /** Solo en pantallas chicas, donde el panel es un cajón. */
  onClose?: () => void;
}) {
  if (openChunk !== null) {
    return <SourceDetail key={openChunk} chunkId={openChunk} onBack={() => onOpenChunk(null)} onNavigate={onOpenChunk} onClose={onClose} />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[22px] font-normal">Fuentes</h2>
        <span className="text-[13px] text-muted">
          {sources.length === 1 ? "1 fragmento" : sources.length ? `${sources.length} fragmentos` : ""}
        </span>
        {onClose && <CloseButton onClose={onClose} />}
      </div>

      {searching && !sources.length ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <span className="sr-only">Buscando en tus apuntes…</span>
          <Skeleton className="h-[132px] rounded-[20px]" />
          <Skeleton className="h-[108px] rounded-[20px]" />
        </div>
      ) : sources.length ? (
        <ul className="flex flex-col gap-3">
          {sources.map((s, i) => (
            <li key={s.chunkId}>
              <button
                type="button"
                onClick={() => onOpenChunk(s.chunkId)}
                className={`group flex w-full flex-col gap-2.5 rounded-[20px] border bg-surface px-[18px] py-4 text-left transition-colors hover:border-line-strong hover:bg-raised ${
                  i === 0 ? "border-accent/60" : "border-line"
                }`}
              >
                <span className="flex items-center gap-2.5 text-[13px]">
                  <span className="flex h-6 shrink-0 items-center rounded-lg bg-s-cover px-2 text-[11px] font-semibold text-s">PDF</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-fg">{s.materialTitle}</span>
                  {s.page && <span className={`shrink-0 ${i === 0 ? "font-semibold text-accent-text" : "text-muted"}`}>pág. {s.page}</span>}
                </span>
                <span className={`line-clamp-4 text-[13.5px] leading-relaxed ${i === 0 ? "border-l-2 border-info pl-3 text-fg-soft" : "text-muted"}`}>
                  «{s.quote}»
                </span>
                <span className="text-[13px] font-semibold text-accent-text opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  Leer en contexto →
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[20px] border border-dashed border-line-strong px-5 py-6 text-center text-sm text-muted">
          {status === "general"
            ? "Esta explicación no sale de tus apuntes."
            : status === "not_found"
              ? "No encontré fragmentos que respondan esto."
              : "Cuando kora responda, acá vas a ver de qué parte de tus PDFs sale cada dato."}
        </p>
      )}
    </div>
  );
}

function SourceDetail({
  chunkId,
  onBack,
  onNavigate,
  onClose,
}: {
  chunkId: number;
  onBack: () => void;
  onNavigate: (chunkId: number) => void;
  onClose?: () => void;
}) {
  const [ctx, setCtx] = useState<SourceContext | null | undefined>(undefined);
  const [moving, startMoving] = useTransition();

  useEffect(() => {
    let alive = true;
    getSourceContext(chunkId).then((c) => alive && setCtx(c));
    return () => {
      alive = false;
    };
  }, [chunkId]);

  const go = (dir: -1 | 1) =>
    startMoving(async () => {
      const next = await getNeighborChunk(chunkId, dir);
      if (next) onNavigate(next);
    });

  const focus = ctx?.chunks.find((c) => c.id === ctx.focusId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver a las fuentes"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line-strong text-fg transition-colors hover:bg-hover"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M11 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          {ctx ? (
            <>
              <span className="truncate text-sm font-medium">{ctx.materialTitle}</span>
              <span className="text-xs text-muted">
                {focus?.page ? `Página ${focus.page}${ctx.pageCount ? ` de ${ctx.pageCount}` : ""}` : "Fragmento"}
              </span>
            </>
          ) : (
            <Skeleton className="h-9 w-48" />
          )}
        </div>
        {onClose && <CloseButton onClose={onClose} />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-[#f4f1ea] px-7 py-8 text-[#1d2330] shadow-pop">
        {ctx === undefined ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <span className="sr-only">Cargando la página…</span>
            {[100, 92, 96, 70, 88].map((w, i) => (
              <span key={i} className="h-3 rounded-full bg-[#e4ded2]" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : ctx === null ? (
          <p className="font-display text-sm">No pude abrir este fragmento. Puede que el PDF se haya borrado.</p>
        ) : (
          <div className="flex flex-col gap-4 font-display text-[13.5px] leading-[1.7]">
            {ctx.chunks.map((c) => (
              <p
                key={c.id}
                className={`whitespace-pre-line ${
                  c.id === ctx.focusId ? "rounded bg-[#7dd3f5]/35 shadow-[0_0_0_6px_rgb(125_211_245_/_0.35)]" : "text-[#4b5162]"
                }`}
              >
                {c.id !== ctx.focusId && c.content.length > 420
                  ? c.id < ctx.focusId
                    ? `…${c.content.slice(-420)}`
                    : `${c.content.slice(0, 420)}…`
                  : c.content}
              </p>
            ))}
          </div>
        )}
      </div>

      {ctx && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
            <button
              type="button"
              disabled={!ctx.hasPrev || moving}
              onClick={() => go(-1)}
              className="h-9 shrink-0 whitespace-nowrap rounded-full border border-line-strong px-3.5 font-medium text-fg transition-colors hover:bg-hover disabled:opacity-40"
            >
              ← Anterior
            </button>
            <span className="min-w-0 text-center text-xs leading-snug">Resaltado: lo que usé</span>
            <button
              type="button"
              disabled={!ctx.hasNext || moving}
              onClick={() => go(1)}
              className="h-9 shrink-0 whitespace-nowrap rounded-full border border-line-strong px-3.5 font-medium text-fg transition-colors hover:bg-hover disabled:opacity-40"
            >
              Siguiente →
            </button>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold">
            {ctx.pdfUrl && (
              <a href={ctx.pdfUrl} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">
                Abrir el PDF{focus?.page ? ` en la página ${focus.page}` : ""} ↗
              </a>
            )}
            {ctx.topicId && (
              <Link href={`/temas/${ctx.topicId}?pdf=${ctx.materialId}`} className="text-accent-text hover:underline">
                Ver el resumen
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Cerrar fuentes"
      className="ml-auto inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-fg"
    >
      <CloseIcon />
    </button>
  );
}
