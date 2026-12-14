import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { estimateTokens, groupPages, withPageMarkers } from "./chunk";
import { addUsage, estimateCostUsd, type TokenUsage } from "./pricing";

/** Modelo por defecto del piloto (decidido el 14/12/2026). Se cambia con KORA_SUMMARY_MODEL. */
export const DEFAULT_SUMMARY_MODEL = "claude-opus-5-5";
/** Subir cuando cambie el prompt o el esquema: invalida la reutilización de resúmenes. */
export const SUMMARY_PROMPT_VERSION = "summary-v1";
/** Hasta este tamaño el documento va en una sola llamada; más grande se resume por partes. */
export const SINGLE_CALL_MAX_TOKENS = 150_000;
/** Tamaño de cada parte en documentos largos. */
export const PART_MAX_TOKENS = 60_000;

export const SummarySchema = z.object({
  titulo: z.string().describe("Título del documento o del tema que trata"),
  idea_central: z.string().describe("La idea central en 2 a 4 oraciones"),
  puntos_clave: z.array(z.string()).describe("Entre 5 y 10 puntos clave, una oración cada uno"),
  secciones: z
    .array(
      z.object({
        titulo: z.string(),
        resumen: z.string().describe("Resumen de la sección en 1 a 3 párrafos"),
        paginas: z.array(z.number().int()).describe("Páginas del documento donde está esta sección"),
      }),
    )
    .describe("Las secciones del documento en orden"),
  glosario: z
    .array(z.object({ termino: z.string(), definicion: z.string() }))
    .describe("Términos técnicos importantes con su definición según el documento"),
  preguntas_repaso: z
    .array(z.string())
    .describe("Entre 3 y 8 preguntas para que el alumno verifique si entendió"),
});
export type Summary = z.infer<typeof SummarySchema>;

const SYSTEM_PROMPT = `Sos el asistente de estudio de kora.ai. Resumís material de estudio (apuntes, papers, capítulos de libros) para alumnos universitarios y autodidactas.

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
  client?: Anthropic;
  model?: string;
  /** Título que puso el usuario; ayuda cuando el PDF no tiene uno. */
  title?: string;
}

type UserContent = Anthropic.Beta.Messages.BetaContentBlockParam[];

async function callClaude(content: UserContent, opts: SummarizeOptions): Promise<{ summary: Summary; model: string; usage: TokenUsage }> {
  const client = opts.client ?? new Anthropic();
  const model = opts.model ?? process.env.KORA_SUMMARY_MODEL ?? DEFAULT_SUMMARY_MODEL;

  const response = await client.beta.messages.parse({
    model,
    max_tokens: 16000,
    // Si el clasificador de seguridad rechaza el pedido, la API reintenta con otro modelo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "low", format: zodOutputFormat(SummarySchema) },
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw new SummaryError("El modelo no pudo resumir este documento.", "refusal");
  }
  if (response.stop_reason === "max_tokens") {
    throw new SummaryError("El resumen quedó cortado. Probá con un documento más corto.", "max_tokens");
  }
  if (!response.parsed_output) {
    throw new SummaryError("La respuesta del modelo no tuvo el formato esperado.", "invalid_output");
  }
  return { summary: response.parsed_output, model: response.model, usage: response.usage };
}

export class SummaryError extends Error {
  constructor(
    message: string,
    readonly code: "refusal" | "max_tokens" | "invalid_output" | "empty",
  ) {
    super(message);
    this.name = "SummaryError";
  }
}

function instruction(title: string | undefined, extra = ""): string {
  const t = title ? ` El alumno lo tituló "${title}".` : "";
  return `Resumí este documento para estudiar.${t}${extra}`;
}

function finish(parts: { summary: Summary; model: string; usage: TokenUsage }[], final: { summary: Summary; model: string; usage: TokenUsage }): SummaryResult {
  const usage = [...parts, final].map((p) => p.usage).reduce(addUsage);
  // El costo se calcula por llamada, por si una parte la atendió un modelo de respaldo.
  const costs = [...parts, final].map((p) => estimateCostUsd(p.model, p.usage));
  const costUsd = costs.some((c) => c === null) ? null : costs.reduce<number>((a, c) => a + (c ?? 0), 0);
  return { summary: final.summary, model: final.model, usage, costUsd, promptVersion: SUMMARY_PROMPT_VERSION };
}

/**
 * Resume un documento a partir del texto extraído por página.
 * Hasta ~150.000 tokens va en una sola llamada; si es más largo, resume por partes
 * y después une los resúmenes parciales.
 */
export async function summarizePages(pages: string[], opts: SummarizeOptions = {}): Promise<SummaryResult> {
  const text = withPageMarkers(pages);
  if (text.replace(/\[\[página \d+\]\]/g, "").trim().length === 0) {
    throw new SummaryError("El documento no tiene texto para resumir.", "empty");
  }

  if (estimateTokens(text) <= SINGLE_CALL_MAX_TOKENS) {
    const final = await callClaude(
      [
        { type: "text", text: `<documento>\n${text}\n</documento>` },
        { type: "text", text: instruction(opts.title) },
      ],
      opts,
    );
    return finish([], final);
  }

  const groups = groupPages(pages, PART_MAX_TOKENS);
  const parts = [];
  for (const [i, g] of groups.entries()) {
    const last = g.firstPage + g.pages.length - 1;
    parts.push(
      await callClaude(
        [
          { type: "text", text: `<documento parte="${i + 1} de ${groups.length}">\n${withPageMarkers(g.pages, g.firstPage)}\n</documento>` },
          { type: "text", text: instruction(opts.title, ` Es la parte ${i + 1} de ${groups.length} (páginas ${g.firstPage} a ${last}).`) },
        ],
        opts,
      ),
    );
  }

  const merged = parts.map((p, i) => `<resumen_parcial parte="${i + 1}">\n${JSON.stringify(p.summary)}\n</resumen_parcial>`).join("\n\n");
  const final = await callClaude(
    [
      { type: "text", text: merged },
      {
        type: "text",
        text: instruction(
          opts.title,
          " Te paso los resúmenes parciales de cada parte, en orden. Uní todo en un único resumen del documento completo, sin repetir puntos y conservando las páginas.",
        ),
      },
    ],
    opts,
  );
  return finish(parts, final);
}

/**
 * Resume un PDF escaneado: se manda el archivo entero y Claude lee las páginas con visión.
 * Es 3 a 4 veces más caro por página que mandar texto, por eso solo se usa cuando no hay texto.
 */
export async function summarizePdfDocument(bytes: Uint8Array, opts: SummarizeOptions = {}): Promise<SummaryResult> {
  const final = await callClaude(
    [
      {
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: Buffer.from(bytes).toString("base64") },
      },
      { type: "text", text: instruction(opts.title) },
    ],
    opts,
  );
  return finish([], final);
}

/** Convierte el resumen a Markdown (para mostrar o exportar). */
export function summaryToMarkdown(s: Summary): string {
  const pages = (p: number[]) => (p.length ? ` _(pág. ${p.join(", ")})_` : "");
  return [
    `# ${s.titulo}`,
    s.idea_central,
    `## Puntos clave`,
    s.puntos_clave.map((p) => `- ${p}`).join("\n"),
    ...s.secciones.map((sec) => `## ${sec.titulo}${pages(sec.paginas)}\n\n${sec.resumen}`),
    s.glosario.length ? `## Glosario\n\n${s.glosario.map((g) => `- **${g.termino}:** ${g.definicion}`).join("\n")}` : "",
    s.preguntas_repaso.length ? `## Preguntas de repaso\n\n${s.preguntas_repaso.map((q, i) => `${i + 1}. ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
