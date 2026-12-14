"use client";

import { useT } from "@/i18n/client";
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
  const r = useT().consultas.readiness;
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
            <b className="font-semibold text-fg">{r.allReady(s.ready)}</b>
            {s.scanned > 0 && r.scanned(s.scanned)}
          </>
        ) : (
          <>
            <b className="font-semibold text-fg">{r.partReady(s.ready, s.total)}</b>{" "}
            {s.reading.length === 1 ? r.readingOne(s.reading[0]) : r.readingMany(s.reading.length)}
          </>
        )}
      </span>
    </div>
  );
}
