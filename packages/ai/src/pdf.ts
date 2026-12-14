import { extractText, getDocumentProxy } from "unpdf";

/** Una página con texto útil tiene al menos esta cantidad de caracteres. */
export const MIN_CHARS_PER_PAGE = 100;
/** Si más de esta fracción de páginas no tiene texto, el PDF se trata como escaneado. */
export const SCANNED_PAGE_RATIO = 0.3;

export interface ExtractedPdf {
  /** Texto limpio de cada página, en orden (página 1 = índice 0). */
  pages: string[];
  totalPages: number;
  /** true si el PDF es mayormente imágenes y hay que leerlo con visión. */
  isScanned: boolean;
}

/** Extrae el texto de un PDF página por página, lo limpia y detecta si es escaneado. */
export async function extractPdf(bytes: Uint8Array): Promise<ExtractedPdf> {
  // pdf.js se queda con el buffer: le pasamos una copia.
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const pages = cleanPages(text);
    return { pages, totalPages, isScanned: isMostlyScanned(pages) };
  } finally {
    await pdf.cleanup();
  }
}

export function isMostlyScanned(pages: string[]): boolean {
  if (pages.length === 0) return true;
  const empty = pages.filter((p) => p.trim().length < MIN_CHARS_PER_PAGE).length;
  return empty / pages.length > SCANNED_PAGE_RATIO;
}

/**
 * Limpia el texto de cada página:
 * - quita encabezados y pies que se repiten en la mayoría de las páginas,
 * - une palabras cortadas con guion al final de línea,
 * - normaliza espacios y saltos de línea.
 */
export function cleanPages(rawPages: string[]): string[] {
  const linesPerPage = rawPages.map((p) =>
    p
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t ]+/g, " ").trim()),
  );

  const repeated = repeatedEdgeLines(linesPerPage);

  return linesPerPage.map((lines) => {
    const kept = lines.filter((l, i) => {
      const isEdge = i === 0 || i === lines.length - 1;
      return !(isEdge && repeated.has(normalizeEdge(l)));
    });
    return kept
      .join("\n")
      .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  });
}

const MAX_EDGE_LINE_CHARS = 80;

/** Normaliza una línea de borde para comparar: los números de página varían. */
function normalizeEdge(line: string): string {
  return line.toLowerCase().replace(/\d+/g, "#").trim();
}

/** Primeras o últimas líneas de página que aparecen en ≥ 60% de las páginas (mín. 3). */
function repeatedEdgeLines(linesPerPage: string[][]): Set<string> {
  if (linesPerPage.length < 3) return new Set();
  const counts = new Map<string, number>();
  for (const lines of linesPerPage) {
    const edges = new Set(
      [lines[0] ?? "", lines.at(-1) ?? ""]
        .map(normalizeEdge)
        // Encabezados y pies son cortos; una línea larga es contenido aunque se parezca.
        .filter((l) => l.length > 0 && l.length <= MAX_EDGE_LINE_CHARS),
    );
    for (const e of edges) counts.set(e, (counts.get(e) ?? 0) + 1);
  }
  const threshold = Math.max(3, Math.ceil(linesPerPage.length * 0.6));
  return new Set([...counts].filter(([, n]) => n >= threshold).map(([l]) => l));
}
