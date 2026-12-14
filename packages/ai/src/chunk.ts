/**
 * Estimación rápida de tokens para texto en español con el tokenizador
 * de los modelos Claude actuales (~3,5 caracteres por token). Solo para
 * decidir cortes; el costo real sale de `usage` en la respuesta.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

export interface TextChunk {
  index: number;
  /** Página (1-based) donde empieza el fragmento. */
  page: number;
  content: string;
  tokenCount: number;
}

/**
 * Corta las páginas en fragmentos de ~maxTokens respetando párrafos,
 * para guardar en `material_chunks` (búsqueda y chat sobre el documento).
 */
export function chunkPages(pages: string[], maxTokens = 800): TextChunk[] {
  const chunks: TextChunk[] = [];
  let buffer: string[] = [];
  let bufferTokens = 0;
  let bufferPage = 1;

  const flush = () => {
    const content = buffer.join("\n\n").trim();
    if (content) {
      chunks.push({ index: chunks.length, page: bufferPage, content, tokenCount: estimateTokens(content) });
    }
    buffer = [];
    bufferTokens = 0;
  };

  pages.forEach((pageText, i) => {
    for (const paragraph of pageText.split(/\n{2,}/)) {
      const p = paragraph.trim();
      if (!p) continue;
      const t = estimateTokens(p);
      if (bufferTokens > 0 && bufferTokens + t > maxTokens) flush();
      if (bufferTokens === 0) bufferPage = i + 1;
      buffer.push(p);
      bufferTokens += t;
    }
  });
  flush();
  return chunks;
}

/** Texto del documento con marcadores de página para que el resumen cite páginas. */
export function withPageMarkers(pages: string[], firstPage = 1): string {
  return pages
    .map((text, i) => `[[página ${firstPage + i}]]\n${text}`)
    .join("\n\n");
}

/** Agrupa páginas en bloques de hasta maxTokens (para documentos largos). */
export function groupPages(pages: string[], maxTokens: number): { firstPage: number; pages: string[] }[] {
  const groups: { firstPage: number; pages: string[] }[] = [];
  let current: string[] = [];
  let currentTokens = 0;
  let firstPage = 1;
  pages.forEach((text, i) => {
    const t = estimateTokens(text);
    if (current.length > 0 && currentTokens + t > maxTokens) {
      groups.push({ firstPage, pages: current });
      current = [];
      currentTokens = 0;
    }
    if (current.length === 0) firstPage = i + 1;
    current.push(text);
    currentTokens += t;
  });
  if (current.length > 0) groups.push({ firstPage, pages: current });
  return groups;
}
