import type { Summary } from "@kora/ai";

/** Lo que el worker guarda en ai_outputs.content para un resumen. */
export type SummaryContent = { markdown: string; summary: Summary; scanned?: boolean };

export function SummaryView({ content }: { content: SummaryContent }) {
  const s = content.summary;
  return (
    <article className="mt-4 flex flex-col gap-5 border-t border-black/10 pt-4 text-[15px] leading-relaxed dark:border-white/15">
      <div>
        <h2 className="text-xl font-semibold">{s.titulo}</h2>
        <p className="mt-2">{s.idea_central}</p>
      </div>

      <section>
        <h3 className="font-semibold">Puntos clave</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {s.puntos_clave.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </section>

      {s.secciones.map((sec, i) => (
        <section key={i}>
          <h3 className="font-semibold">
            {sec.titulo}
            {sec.paginas.length > 0 && (
              <span className="ml-2 text-sm font-normal text-zinc-500">pág. {sec.paginas.join(", ")}</span>
            )}
          </h3>
          <p className="mt-1 whitespace-pre-line">{sec.resumen}</p>
        </section>
      ))}

      {s.glosario.length > 0 && (
        <section>
          <h3 className="font-semibold">Glosario</h3>
          <dl className="mt-2 space-y-1">
            {s.glosario.map((g, i) => (
              <div key={i}>
                <dt className="inline font-medium">{g.termino}: </dt>
                <dd className="inline">{g.definicion}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {s.preguntas_repaso.length > 0 && (
        <section>
          <h3 className="font-semibold">Preguntas de repaso</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {s.preguntas_repaso.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        </section>
      )}

      {content.scanned && (
        <p className="text-sm text-zinc-500">
          Este PDF era escaneado: se leyó como imagen y puede tener errores de lectura.
        </p>
      )}
    </article>
  );
}
