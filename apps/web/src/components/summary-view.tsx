"use client";

import type { Summary } from "@kora/ai";
import { useId, useState } from "react";

/** Lo que el worker guarda en ai_outputs.content para un resumen. */
export type SummaryContent = { markdown: string; summary: Summary; scanned?: boolean };

type Tab = "resumen" | "glosario" | "preguntas";

export function SummaryView({ content }: { content: SummaryContent }) {
  const s = content.summary;
  const [tab, setTab] = useState<Tab>("resumen");
  const id = useId();

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "resumen", label: "Resumen" },
    ...(s.glosario.length ? [{ key: "glosario" as const, label: "Glosario", count: s.glosario.length }] : []),
    ...(s.preguntas_repaso.length
      ? [{ key: "preguntas" as const, label: "Preguntas de repaso", count: s.preguntas_repaso.length }]
      : []),
  ];

  return (
    <article className="flex flex-col gap-5 border-t border-line pt-4 text-[15px] leading-relaxed">
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Partes del resumen" className="-mx-1 flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              id={`${id}-${t.key}`}
              role="tab"
              type="button"
              aria-selected={tab === t.key}
              aria-controls={`${id}-panel`}
              onClick={() => setTab(t.key)}
              className={`h-9 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors ${
                tab === t.key ? "bg-hover text-fg" : "text-muted hover:bg-subtle hover:text-fg"
              }`}
            >
              {t.label}
              {t.count !== undefined && <span className="ml-1.5 text-faint">{t.count}</span>}
            </button>
          ))}
        </div>
      )}

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="flex flex-col gap-6">
        {tab === "resumen" && (
          <>
            <div className="flex flex-col gap-3">
              <h3 className="font-display text-[22px] font-semibold leading-snug">{s.titulo}</h3>
              <p className="rounded-xl bg-accent-soft px-4 py-3.5">
                <span className="font-semibold">Idea central: </span>
                {s.idea_central}
              </p>
            </div>

            <section className="flex flex-col gap-2">
              <h4 className="font-semibold">Puntos clave</h4>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-accent-text">
                {s.puntos_clave.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </section>

            {s.secciones.map((sec, i) => (
              <section key={i} className="flex flex-col gap-1.5">
                <h4 className="font-semibold">
                  {sec.titulo}
                  {sec.paginas.length > 0 && (
                    <span className="ml-2 text-[13px] font-normal text-muted">pág. {sec.paginas.join(", ")}</span>
                  )}
                </h4>
                <p className="whitespace-pre-line text-fg/90">{sec.resumen}</p>
              </section>
            ))}
          </>
        )}

        {tab === "glosario" && (
          <dl className="flex flex-col divide-y divide-line">
            {s.glosario.map((g, i) => (
              <div key={i} className="flex flex-col gap-0.5 py-3 first:pt-0">
                <dt className="font-semibold">{g.termino}</dt>
                <dd className="text-fg/85">{g.definicion}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === "preguntas" && (
          <ol className="flex flex-col gap-2.5">
            {s.preguntas_repaso.map((q, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-hover text-xs font-semibold text-muted">
                  {i + 1}
                </span>
                <span>{q}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {content.scanned && (
        <p className="text-[13px] text-muted">
          Este PDF era escaneado: se leyó como imagen y puede tener errores de lectura.
        </p>
      )}
    </article>
  );
}
