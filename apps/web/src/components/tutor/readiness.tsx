import type { Readiness } from "@/lib/tutor-types";

/** ready: se pueden consultar · pending: todavía se están leyendo · scanned: sin texto (escaneados). */
export function readinessSummary(readiness: Readiness[]) {
  let ready = 0;
  let pending = 0;
  let scanned = 0;
  const reading: string[] = [];
  for (const r of readiness) {
    if (r.status === "failed") continue;
    if (r.chunks > 0 && r.embedded >= r.chunks) ready++;
    else if (r.status === "ready" && r.chunks === 0) scanned++;
    else {
      pending++;
      reading.push(r.title);
    }
  }
  return { ready, pending, scanned, total: ready + pending + scanned, reading };
}

/** "3 de 4 PDFs listos para consultas. Todavía estoy leyendo «…»." */
export function ReadinessBar({ readiness }: { readiness: Readiness[] }) {
  const s = readinessSummary(readiness);
  if (!s.total) return null;
  const segments = Math.min(s.total, 8);
  const filled = Math.round((s.ready / s.total) * segments);

  return (
    <div role="status" className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface px-[18px] py-3.5 text-sm text-fg-soft">
      <span aria-hidden="true" className="flex shrink-0 gap-1">
        {Array.from({ length: segments }, (_, i) => (
          <span key={i} className={`h-1.5 w-[22px] rounded-full ${i < filled ? "bg-accent" : "bg-line-strong"}`} />
        ))}
      </span>
      <span className="min-w-0 flex-1">
        {s.pending === 0 ? (
          <>
            <b className="font-semibold text-fg">{s.ready === 1 ? "Tu PDF está listo" : `Tus ${s.ready} PDFs están listos`} para consultas.</b>
            {s.scanned > 0 && ` ${s.scanned === 1 ? "Uno es escaneado" : `${s.scanned} son escaneados`} y todavía no lo puedo leer para responder.`}
          </>
        ) : (
          <>
            <b className="font-semibold text-fg">
              {s.ready} de {s.total} PDFs listos para consultas.
            </b>{" "}
            {s.reading.length === 1 ? `Todavía estoy leyendo «${s.reading[0]}»;` : `Todavía estoy leyendo ${s.reading.length} PDFs;`} en un par de
            minutos {s.reading.length === 1 ? "también entra" : "también entran"}.
          </>
        )}
      </span>
    </div>
  );
}
