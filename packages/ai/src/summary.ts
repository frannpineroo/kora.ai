import { estimateTokens, groupPages, withPageMarkers } from "./chunk";
import { addUsage, type TokenUsage } from "./pricing";
import { providerFromEnv, SummaryError, type PromptPart, type ProviderResult, type SummaryProvider } from "./providers";
import type { Summary } from "./summary-schema";

export { SummarySchema, type Summary } from "./summary-schema";

/** Subir cuando cambie el prompt o el esquema: invalida la reutilización de resúmenes. */
export const SUMMARY_PROMPT_VERSION = "summary-v1";
/** Hasta este tamaño el documento va en una sola llamada; más grande se resume por partes. */
export const SINGLE_CALL_MAX_TOKENS = 150_000;
/** Tamaño de cada parte en documentos largos. */
export const PART_MAX_TOKENS = 60_000;

/** Idiomas en que se puede pedir el resumen. Sin idioma, se escribe en el del documento. */
export type SummaryLanguage = "en" | "es";

const LANGUAGE_RULE: Record<SummaryLanguage, string> = {
  en: "Escribí todo el resumen en inglés, aunque el documento esté en otro idioma: un inglés natural de Estados Unidos, claro y académico, como lo escribiría un buen tutor universitario nativo. Traducí también los títulos, el glosario y las preguntas; dejá en el idioma original solo los nombres propios, las citas textuales y los términos técnicos que no tengan traducción establecida.",
  es: "Escribí todo el resumen en español, aunque el documento esté en otro idioma: un español neutro y claro. Traducí también los títulos, el glosario y las preguntas; dejá en el idioma original solo los nombres propios, las citas textuales y los términos técnicos que no tengan traducción establecida.",
};

/** Versión del prompt según el idioma pedido: un resumen en inglés no se reutiliza para quien lo pidió en español. */
export function summaryPromptVersion(language?: SummaryLanguage): string {
  return language ? `${SUMMARY_PROMPT_VERSION}+${language}` : SUMMARY_PROMPT_VERSION;
}

/** Prompt de sistema; con idioma, el resumen sale siempre en ese idioma. */
export function systemPrompt(language?: SummaryLanguage): string {
  return language
    ? SYSTEM_PROMPT.replace(/^- Escribí en el mismo idioma que el documento\..*$/m, `- ${LANGUAGE_RULE[language]}`)
    : SYSTEM_PROMPT;
}

export const SYSTEM_PROMPT = `Sos el asistente de estudio de kora.ai. Resumís material de estudio (apuntes, papers, capítulos de libros) para alumnos universitarios y autodidactas.

Reglas:
- Escribí en el mismo idioma que el documento. Si está en español, usá un español neutro y claro.
- Basate solo en el documento. No agregues información que no esté en él.
- El texto trae marcadores [[página N]]. Usalos para completar "paginas" de cada sección.
- El resumen tiene que servir para estudiar: priorizá definiciones, relaciones entre conceptos, fórmulas, fechas y ejemplos importantes.
- Extensión total: unas 800 a 1.500 palabras, según el largo del documento.`;

export interface SummaryResult {
  summary: Summary;
  model: string;
  usage: TokenUsage;
  costUsd: number | null;
  promptVersion: string;
}

export interface SummarizeOptions {
  /** Proveedor de IA. Por defecto se elige con KORA_AI_PROVIDER (Gemini si no está). */
  provider?: SummaryProvider;
  /** Título que puso el usuario; ayuda cuando el PDF no tiene uno. */
  title?: string;
  /** Idioma del resumen. Sin definir: el mismo idioma del documento. */
  language?: SummaryLanguage;
}

function instruction(title: string | undefined, extra = ""): string {
  const t = title ? ` El alumno lo tituló "${title}".` : "";
  return `Resumí este documento para estudiar.${t}${extra}`;
}

function finish(calls: ProviderResult[], language?: SummaryLanguage): SummaryResult {
  const final = calls.at(-1)!;
  const usage = calls.map((c) => c.usage).reduce(addUsage);
  // El costo se suma por llamada, por si una parte la atendió un modelo de respaldo.
  const costUsd = calls.some((c) => c.costUsd === null) ? null : calls.reduce((a, c) => a + (c.costUsd ?? 0), 0);
  return { summary: final.summary, model: final.model, usage, costUsd, promptVersion: summaryPromptVersion(language) };
}

/**
 * Resume un documento a partir del texto extraído por página.
 * Hasta ~150.000 tokens va en una sola llamada; si es más largo, resume por partes
 * y después une los resúmenes parciales.
 */
export async function summarizePages(pages: string[], opts: SummarizeOptions = {}): Promise<SummaryResult> {
  const provider = opts.provider ?? providerFromEnv();
  const system = systemPrompt(opts.language);
  const call = (parts: PromptPart[]) => provider.generate(parts, system);

  const text = withPageMarkers(pages);
  if (text.replace(/\[\[página \d+\]\]/g, "").trim().length === 0) {
    throw new SummaryError("El documento no tiene texto para resumir.", "empty");
  }

  if (estimateTokens(text) <= SINGLE_CALL_MAX_TOKENS) {
    return finish([
      await call([
        { type: "text", text: `<documento>\n${text}\n</documento>` },
        { type: "text", text: instruction(opts.title) },
      ]),
    ], opts.language);
  }

  const groups = groupPages(pages, PART_MAX_TOKENS);
  const parts: ProviderResult[] = [];
  for (const [i, g] of groups.entries()) {
    const last = g.firstPage + g.pages.length - 1;
    parts.push(
      await call([
        { type: "text", text: `<documento parte="${i + 1} de ${groups.length}">\n${withPageMarkers(g.pages, g.firstPage)}\n</documento>` },
        { type: "text", text: instruction(opts.title, ` Es la parte ${i + 1} de ${groups.length} (páginas ${g.firstPage} a ${last}).`) },
      ]),
    );
  }

  const merged = parts.map((p, i) => `<resumen_parcial parte="${i + 1}">\n${JSON.stringify(p.summary)}\n</resumen_parcial>`).join("\n\n");
  const final = await call([
    { type: "text", text: merged },
    {
      type: "text",
      text: instruction(
        opts.title,
        " Te paso los resúmenes parciales de cada parte, en orden. Uní todo en un único resumen del documento completo, sin repetir puntos y conservando las páginas.",
      ),
    },
  ]);
  return finish([...parts, final], opts.language);
}

/**
 * Resume un PDF escaneado: se manda el archivo entero y el modelo lee las páginas con visión.
 * Es más caro por página que mandar texto, por eso solo se usa cuando no hay texto.
 */
export async function summarizePdfDocument(bytes: Uint8Array, opts: SummarizeOptions = {}): Promise<SummaryResult> {
  const provider = opts.provider ?? providerFromEnv();
  return finish([
    await provider.generate(
      [
        { type: "pdf", data: bytes },
        { type: "text", text: instruction(opts.title) },
      ],
      systemPrompt(opts.language),
    ),
  ], opts.language);
}

const MARKDOWN_LABELS: Record<SummaryLanguage, { page: string; keyPoints: string; glossary: string; questions: string }> = {
  es: { page: "pág.", keyPoints: "Puntos clave", glossary: "Glosario", questions: "Preguntas de repaso" },
  en: { page: "p.", keyPoints: "Key points", glossary: "Glossary", questions: "Review questions" },
};

/** Convierte el resumen a Markdown (para mostrar o exportar). Los encabezados van en `language`. */
export function summaryToMarkdown(s: Summary, language: SummaryLanguage = "es"): string {
  const l = MARKDOWN_LABELS[language];
  const pages = (p: number[]) => (p.length ? ` _(${l.page} ${p.join(", ")})_` : "");
  return [
    `# ${s.titulo}`,
    s.idea_central,
    `## ${l.keyPoints}`,
    s.puntos_clave.map((p) => `- ${p}`).join("\n"),
    ...s.secciones.map((sec) => `## ${sec.titulo}${pages(sec.paginas)}\n\n${sec.resumen}`),
    s.glosario.length ? `## ${l.glossary}\n\n${s.glosario.map((g) => `- **${g.termino}:** ${g.definicion}`).join("\n")}` : "",
    s.preguntas_repaso.length ? `## ${l.questions}\n\n${s.preguntas_repaso.map((q, i) => `${i + 1}. ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
