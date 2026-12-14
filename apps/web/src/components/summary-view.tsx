"use client";

import type { Summary } from "@kora/ai";
import { useId, useState } from "react";
import { useT } from "@/i18n/client";
import { pageRanges } from "@/lib/study";

/** Lo que el worker guarda en ai_outputs.content para un resumen. */
export type SummaryContent = { markdown: string; summary: Summary; scanned?: boolean };

export type SummaryTab = "resumen" | "glosario" | "preguntas";

/** Resumen en formato editorial: título en Fraunces, idea central destacada, puntos clave numerados. */
export function SummaryView({ content, initialTab = "resumen" }: { content: SummaryContent; initialTab?: SummaryTab }) {
  const s = content.summary;
  const dict = useT();
  const t = dict.summary;
  const tabs: { key: SummaryTab; label: string; count?: number }[] = [
    { key: "resumen", label: t.summary },
    ...(s.glosario.length ? [{ key: "glosario" as const, label: t.glossary, count: s.glosario.length }] : []),
    ...(s.preguntas_repaso.length
      ? [{ key: "preguntas" as const, label: t.questions, count: s.preguntas_repaso.length }]
      : []),
  ];
  const [tab, setTab] = useState<SummaryTab>(tabs.some((x) => x.key === initialTab) ? initialTab : "resumen");
  const id = useId();

  return (
    <article className="flex flex-col gap-7 text-[15px] leading-relaxed">
      {tabs.length > 1 && (
        <div
          role="tablist"
          aria-label={t.tabsLabel}
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-bg p-1"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const i = tabs.findIndex((x) => x.key === tab);
            const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
            setTab(next.key);
            document.getElementById(`${id}-${next.key}`)?.focus();
          }}
        >
          {tabs.map((x) => (
            <button
              key={x.key}
              id={`${id}-${x.key}`}
              role="tab"
              type="button"
              aria-selected={tab === x.key}
              aria-controls={`${id}-panel`}
              tabIndex={tab === x.key ? 0 : -1}
              onClick={() => setTab(x.key)}
              className={`h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${
                tab === x.key ? "bg-accent text-accent-fg" : "text-muted hover:bg-hover hover:text-fg"
              }`}
            >
              {x.label}
              {x.count !== undefined && (
                <span className={`ml-1.5 ${tab === x.key ? "opacity-70" : "text-faint"}`}>· {x.count}</span>
              )}
            </button>
          ))}
        </div>
      )}

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="flex flex-col gap-8">
        {tab === "resumen" && (
          <>
            <div className="flex flex-col gap-5">
              <h2 className="font-display text-[32px] font-normal leading-[1.12] tracking-tight">{s.titulo}</h2>
              {s.idea_central && (
                <blockquote className="rounded-[20px] border-l-[3px] border-accent bg-quote px-6 py-5">
                  <p className="mb-1.5 text-xs font-semibold text-accent-text">{t.centralIdea}</p>
                  <p className="font-display text-[19px] leading-snug">{s.idea_central}</p>
                </blockquote>
              )}
            </div>

            {s.puntos_clave.length > 0 && (
              <section className="flex flex-col gap-4">
                <h3 className="font-display text-[22px]">{t.keyPoints}</h3>
                <ol className="flex flex-col gap-3">
                  {s.puntos_clave.map((p, i) => (
                    <li key={i} className="flex gap-4">
                      <span className="w-6 shrink-0 pt-px text-right font-display text-lg italic leading-normal text-accent-text">
                        {i + 1}
                      </span>
                      <span className="text-fg-soft">{p}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {s.secciones.map((sec, i) => (
              <section key={i} className="flex flex-col gap-2 border-t border-line pt-6">
                <h3 className="flex flex-wrap items-baseline gap-x-3 font-display text-[22px] leading-snug">
                  {sec.titulo}
                  {sec.paginas.length > 0 && (
                    <span className="font-sans text-[13px] font-normal text-muted">{dict.study.pages(pageRanges(sec.paginas))}</span>
                  )}
                </h3>
                <p className="whitespace-pre-line text-fg-soft">{sec.resumen}</p>
              </section>
            ))}
          </>
        )}

        {tab === "glosario" && (
          <dl className="grid gap-3 sm:grid-cols-2">
            {s.glosario.map((g, i) => (
              <div key={i} className="flex flex-col gap-1 rounded-[20px] border border-line bg-bg px-5 py-4">
                <dt className="font-display text-lg">{g.termino}</dt>
                <dd className="text-[14px] text-fg-soft">{g.definicion}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === "preguntas" && (
          <ol className="flex flex-col gap-3">
            {s.preguntas_repaso.map((q, i) => (
              <li key={i} className="flex gap-4 rounded-[20px] border border-line bg-bg px-5 py-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-quote font-display text-[15px] italic text-accent-text">
                  {i + 1}
                </span>
                <span className="pt-1">{q}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {content.scanned && (
        <p className="text-[13px] text-muted">
          {t.scanned}
        </p>
      )}
    </article>
  );
}
