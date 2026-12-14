import type { Dictionary } from "@/i18n/dictionaries";
import { refRange, type SourceRef } from "@/lib/study";
import type { SourceRow } from "./types";

/** "MIA · págs. 17–54": de qué fuente y qué páginas sale algo. Una sola línea, discreta. */
export function SourceChip({
  sourceRef,
  sources,
  t,
  href,
}: {
  sourceRef: SourceRef;
  sources: Pick<SourceRow, "id" | "title">[];
  t: Dictionary;
  href?: string;
}) {
  const source = sources.find((s) => s.id === sourceRef.material_id);
  if (!source) return null;
  const range = refRange(sourceRef);
  const label = range ? `${shortTitle(source.title)} · ${t.study.pages(range)}` : shortTitle(source.title);
  const cls =
    "inline-flex h-7 max-w-full items-center truncate whitespace-nowrap rounded-full bg-hover px-3 text-[12.5px] text-muted";
  return href ? (
    <a href={href} className={`${cls} transition-colors hover:text-fg`} title={source.title}>
      {label}
    </a>
  ) : (
    <span className={cls} title={source.title}>
      {label}
    </span>
  );
}

/** Títulos largos de archivo ("MIA — Programa y apuntes 2026 v3") quedan en algo legible. */
export function shortTitle(title: string, max = 28): string {
  const clean = title.replace(/\.(pdf|docx)$/i, "").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}
