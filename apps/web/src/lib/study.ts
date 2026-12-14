import type { ModuleContent, PlanContent, SourceRef } from "@kora/ai";

export type { ModuleContent, PlanContent, SourceRef };

/**
 * Junta páginas sueltas en rangos cortos: [17, 18, 19, 20, 31] → "17–20, 31".
 * Muestra como mucho `max` rangos; si hay más, agrega "…".
 */
export function pageRanges(pages: number[], max = 3): string {
  const sorted = [...new Set(pages.filter((p) => Number.isFinite(p) && p > 0))].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const p of [...sorted.slice(1), Infinity]) {
    if (p === prev! + 1) {
      prev = p;
      continue;
    }
    if (start !== undefined) ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
    start = p;
    prev = p;
  }
  return ranges.length > max ? `${ranges.slice(0, max).join(", ")}…` : ranges.join(", ");
}

/** "17–54" o "48" para una referencia; "" si no tiene páginas. */
export function refRange(ref: Pick<SourceRef, "from" | "to">): string {
  if (!ref.from) return "";
  return !ref.to || ref.to === ref.from ? `${ref.from}` : `${ref.from}–${ref.to}`;
}

/** Lee refs guardadas como JSON, descartando lo que no tenga forma de referencia. */
export function parseRefs(value: unknown): SourceRef[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((r) =>
    r && typeof r === "object" && typeof (r as SourceRef).material_id === "string"
      ? [{ material_id: (r as SourceRef).material_id, from: Number((r as SourceRef).from) || 0, to: Number((r as SourceRef).to) || 0 }]
      : [],
  );
}

export function isModuleContent(value: unknown): value is ModuleContent {
  return !!value && typeof value === "object" && "module" in value && !!(value as ModuleContent).module;
}

export function isPlanContent(value: unknown): value is PlanContent {
  return !!value && typeof value === "object" && "counts" in value;
}

/** Vistas de la materia (?vista=). */
export const SUBJECT_VIEWS = ["modulos", "ejercicios", "fechas", "fuentes"] as const;
export type SubjectView = (typeof SUBJECT_VIEWS)[number];

/** Pestañas de un módulo (?vista=). */
export const MODULE_TABS = ["resumen", "glosario", "preguntas", "ejercicios", "fuentes"] as const;
export type ModuleTab = (typeof MODULE_TABS)[number];

/** Archivos que se pueden sumar como fuente. */
export const SOURCE_MIME: Record<string, "pdf" | "document"> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
};
export const SOURCE_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const MAX_SOURCE_BYTES = 50 * 1024 * 1024;

export function sourceKindOf(file: File): "pdf" | "document" | null {
  return SOURCE_MIME[file.type] ?? (/\.pdf$/i.test(file.name) ? "pdf" : /\.docx$/i.test(file.name) ? "document" : null);
}

/** YouTube u otro video por su URL. */
export function isVideoUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return ["youtube.com", "youtu.be", "m.youtube.com", "vimeo.com"].includes(host);
  } catch {
    return false;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Dias desde hoy hasta una fecha AAAA-MM-DD (negativo si ya pasó). */
export function daysUntil(isoDate: string, now = new Date()): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = Date.UTC(y!, m! - 1, d!);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

export function formatMb(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function safeFileName(name: string, fallback = "archivo"): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(-100);
  return clean || fallback;
}
