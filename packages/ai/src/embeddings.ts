import { GoogleGenAI } from "@google/genai";
import { estimateTokens } from "./chunk";

/**
 * Embeddings para buscar en los apuntes (consultas con IA).
 * gemini-embedding-2: estable y con plan gratis en Google AI Studio (ai.google.dev/gemini-api/docs/pricing, 14/12/2026).
 * 1536 dimensiones = la columna material_chunks.embedding. Si cambia el modelo o la dimensión,
 * hay que volver a calcular todos los embeddings (no se pueden mezclar).
 */
export const EMBEDDING_MODEL = "gemini-embedding-2";
export const EMBEDDING_DIMENSIONS = 1536;

/** Límite de entrada por pedido según la doc del modelo (8.192 tokens); dejamos margen. */
const MAX_TOKENS_PER_REQUEST = 6000;
/** Un fragmento muy largo se corta para que entre solo en un pedido. */
const MAX_CHARS_PER_TEXT = Math.floor(MAX_TOKENS_PER_REQUEST * 3.5);

/**
 * gemini-embedding-2 no usa task_type: la tarea va escrita en el texto
 * (ai.google.dev/gemini-api/docs/embeddings, búsqueda asimétrica).
 */
export function documentForEmbedding(title: string | null | undefined, text: string): string {
  const t = (title ?? "").replace(/\s+/g, " ").trim() || "none";
  return `title: ${t} | text: ${text.slice(0, MAX_CHARS_PER_TEXT)}`;
}

export function queryForEmbedding(question: string): string {
  return `task: question answering | query: ${question.slice(0, MAX_CHARS_PER_TEXT)}`;
}

export interface Embedder {
  model: string;
  embed(texts: string[]): Promise<number[][]>;
}

/** Agrupa textos en pedidos que no pasen el límite de tokens. */
export function batchByTokens(texts: string[], maxTokens = MAX_TOKENS_PER_REQUEST, maxItems = 50): number[][] {
  const batches: number[][] = [];
  let current: number[] = [];
  let tokens = 0;
  texts.forEach((text, i) => {
    const t = estimateTokens(text);
    if (current.length && (tokens + t > maxTokens || current.length >= maxItems)) {
      batches.push(current);
      current = [];
      tokens = 0;
    }
    current.push(i);
    tokens += t;
  });
  if (current.length) batches.push(current);
  return batches;
}

/** Embeddings con Gemini. Necesita GEMINI_API_KEY. */
export function geminiEmbedder(opts: { client?: GoogleGenAI; model?: string } = {}): Embedder {
  const model = opts.model ?? EMBEDDING_MODEL;
  const ai =
    opts.client ??
    new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { retryOptions: { attempts: 3, initialDelay: 2, maxDelay: 20 } },
    });
  return {
    model,
    async embed(texts) {
      const out: number[][] = new Array(texts.length);
      for (const batch of batchByTokens(texts)) {
        const response = await ai.models.embedContent({
          model,
          // Un Content por texto: así devuelve un embedding por cada uno.
          contents: batch.map((i) => ({ role: "user", parts: [{ text: texts[i] }] })),
          config: { outputDimensionality: EMBEDDING_DIMENSIONS },
        });
        const embeddings = response.embeddings ?? [];
        if (embeddings.length !== batch.length) {
          throw new Error(`Gemini devolvió ${embeddings.length} embeddings para ${batch.length} textos.`);
        }
        batch.forEach((i, j) => {
          const values = embeddings[j]?.values;
          if (!values || values.length !== EMBEDDING_DIMENSIONS) {
            throw new Error(`Embedding con ${values?.length ?? 0} dimensiones; se esperaban ${EMBEDDING_DIMENSIONS}.`);
          }
          out[i] = values;
        });
      }
      return out;
    },
  };
}

/** Formato que acepta pgvector por PostgREST: "[0.1,0.2,…]". */
export function toPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
