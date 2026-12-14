import type { Dictionary } from "@/i18n/dictionaries";

/**
 * Mensaje entendible para un error del worker o de la API de IA (en español o en
 * inglés). Se traducen los conocidos; el resto se muestra recortado.
 */
export function friendlyAiError(raw: string | null | undefined, t: Dictionary["materials"]): string {
  const e = t.errors;
  if (!raw) return e.unexpected;
  if (/API key not valid|API_KEY_INVALID/i.test(raw)) return e.badKey;
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) return e.overloaded;
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(raw)) return e.quota;
  if (/No se pudo leer el PDF/i.test(raw)) return e.unreadable;
  if (/no tiene texto para resumir|no tienen texto para organizar/i.test(raw)) return e.empty;
  if (/solo se pueden resumir PDFs/i.test(raw)) return e.onlyPdf;
  if (/supera los 50 MB/i.test(raw)) return t.tooBig.replace(/\.$/, "");
  const pages = raw.match(/tiene (\d+) páginas; el máximo es (\d+)/);
  if (pages) return e.tooManyPages(Number(pages[1]), Number(pages[2]));
  // Errores de la API en JSON: quedarse con el mensaje.
  const msg = raw.match(/"message"\s*:\s*"([^"]+)"/)?.[1] ?? raw;
  return msg.length > 200 ? `${msg.slice(0, 200)}…` : msg;
}
