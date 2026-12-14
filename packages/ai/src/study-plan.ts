import { z } from "zod";
import { estimateTokens, withPageMarkers } from "./chunk";
import { addUsage } from "./pricing";
import { providerFromEnv, SummaryError, type PromptPart, type ProviderResult, type SummaryProvider } from "./providers";
import type { SummaryLanguage, SummaryResult } from "./summary";

/**
 * "Organizar la materia": la IA lee todas las fuentes de una materia y arma
 * módulos (cada uno con su resumen), ejercicios, fechas, enlaces y datos de la cursada.
 */

/** Subir cuando cambie el prompt o el esquema. */
export const STUDY_PLAN_PROMPT_VERSION = "study-plan-v1";
/** Hasta este tamaño todas las fuentes van en una sola llamada; más grande se lee por partes. */
export const PLAN_SINGLE_CALL_MAX_TOKENS = 200_000;
/** Tamaño de cada parte cuando las fuentes no entran en una llamada. */
export const PLAN_PART_MAX_TOKENS = 90_000;
/** Las respuestas del plan son largas: varios módulos con resumen, más los ejercicios. */
const PLAN_MAX_OUTPUT_TOKENS = 48_000;

const Ref = z.object({
  fuente: z.number().int().describe("Número de la fuente, como viene en <fuente n=…>"),
  desde: z.number().int().describe("Primera página; 0 si la fuente no tiene páginas"),
  hasta: z.number().int().describe("Última página; 0 si la fuente no tiene páginas"),
});

export const StudyPlanSchema = z.object({
  modulos: z
    .array(
      z.object({
        titulo: z.string().describe("Nombre del módulo o unidad, sin el número (ej.: Álgebra lineal)"),
        descripcion: z.string().describe("Qué trata el módulo, en 1 o 2 oraciones"),
        fuentes: z.array(Ref).describe("De dónde sale el módulo: rangos de páginas por fuente"),
        idea_central: z.string().describe("La idea central del módulo en 2 a 4 oraciones"),
        puntos_clave: z.array(z.string()).describe("Entre 4 y 8 puntos clave, una oración cada uno"),
        secciones: z
          .array(
            z.object({
              titulo: z.string(),
              resumen: z.string().describe("Resumen de la sección en 1 o 2 párrafos"),
              fuente: z.number().int(),
              desde: z.number().int(),
              hasta: z.number().int(),
            }),
          )
          .describe("Entre 2 y 6 secciones del módulo, en orden"),
        glosario: z
          .array(z.object({ termino: z.string(), definicion: z.string() }))
          .describe("Entre 4 y 10 términos del módulo"),
        preguntas: z
          .array(z.object({ pregunta: z.string(), respuesta: z.string().describe("Respuesta breve, 1 a 3 oraciones") }))
          .describe("Entre 4 y 8 preguntas de repaso con su respuesta"),
      }),
    )
    .describe("Las unidades de la materia, en el orden en que se cursan"),
  ejercicios: z
    .array(
      z.object({
        modulo: z.number().int().describe("Índice del módulo (desde 1) al que pertenece; 0 si no corresponde a uno"),
        enunciado: z.string().describe("El enunciado completo, como está en la fuente"),
        pista: z.string().describe("Una pista para arrancar, sin dar la respuesta"),
        dificultad: z.number().int().describe("1 fácil, 2 media, 3 difícil"),
        fuente: z.number().int(),
        pagina: z.number().int().describe("Página del enunciado; 0 si no tiene"),
      }),
    )
    .describe("Todos los ejercicios y problemas que aparecen en las fuentes, en orden"),
  fechas: z
    .array(
      z.object({
        titulo: z.string().describe("Ej.: 1.er parcial, Entrega TP 2"),
        fecha: z.string().describe("AAAA-MM-DD; vacío si la fuente no da una fecha exacta"),
        detalle: z.string().describe("Horario, aula, qué entra; vacío si no hay"),
        fuente: z.number().int(),
        pagina: z.number().int(),
      }),
    )
    .describe("Fechas importantes de la cursada: parciales, entregas, recuperatorios, inicio y fin"),
  enlaces: z
    .array(
      z.object({
        titulo: z.string(),
        url: z.string().describe("La URL completa, tal como aparece"),
        fuente: z.number().int(),
        pagina: z.number().int(),
      }),
    )
    .describe("Enlaces que aparecen dentro de las fuentes"),
  datos: z
    .array(
      z.object({
        titulo: z.string().describe("Ej.: Cómo se aprueba, Bibliografía, Horarios, Docentes"),
        detalle: z.string(),
        fuente: z.number().int(),
        desde: z.number().int(),
        hasta: z.number().int(),
      }),
    )
    .describe("Datos de la cursada: condiciones de aprobación, bibliografía, horarios, docentes"),
});
export type StudyPlan = z.infer<typeof StudyPlanSchema>;

/** Una fuente ya leída. pages: texto por página; un documento sin páginas va como una sola. */
export interface PlanSource {
  title: string;
  kind: "pdf" | "document";
  pages: string[];
  /** true si el texto no tiene páginas reales (Word): no se citan páginas. */
  paged: boolean;
}

/** Enlaces que el alumno sumó a la materia (no se leen: van como contexto para "enlaces"). */
export interface PlanLink {
  title: string;
  url: string;
}

const LANGUAGE_RULE: Record<SummaryLanguage, string> = {
  en: "Escribí todo en inglés de Estados Unidos, claro y académico, aunque las fuentes estén en otro idioma. Los enunciados de los ejercicios también van traducidos; dejá en el original solo nombres propios, fórmulas y citas.",
  es: "Escribí todo en español neutro y claro, aunque las fuentes estén en otro idioma. Los enunciados de los ejercicios también van traducidos; dejá en el original solo nombres propios, fórmulas y citas.",
};

const PLAN_SYSTEM_PROMPT = `Sos el asistente de estudio de kora.ai. Un alumno universitario subió todas las fuentes de una materia (programa, apuntes, guías de ejercicios, cronogramas) y vos las organizás para que pueda estudiar.

Reglas:
- Escribí en el idioma de las fuentes. Si están en español, usá un español neutro y claro.
- Basate solo en las fuentes. No inventes fechas, ejercicios, enlaces ni datos.
- Cada fuente viene en <fuente n="N">. Las que tienen páginas traen marcadores [[página P]]: usalos para "desde", "hasta" y "pagina". En fuentes sin páginas, poné 0.
- Módulos: respetá las unidades o módulos que define el programa, si los hay. Si no, agrupá por tema en 3 a 8 módulos. No hagas un módulo con la presentación de la materia: eso va en "datos".
- El resumen de cada módulo tiene que servir para estudiar: definiciones, relaciones entre conceptos, fórmulas, ejemplos importantes. Unas 300 a 600 palabras por módulo entre idea central, puntos clave y secciones.
- Ejercicios: incluí todos los que aparezcan (guías, trabajos prácticos, ejercicios al final de un capítulo), con el enunciado completo. Si son más de 80, quedate con los primeros 80.
- Fechas: solo las que estén escritas en las fuentes. Si falta el año, deducilo del contexto (por ejemplo, el año del cronograma); si no se puede, dejá la fecha vacía y ponela en el detalle.
- Enlaces: solo URLs completas que aparezcan en las fuentes.`;

export function planSystemPrompt(language?: SummaryLanguage): string {
  return language
    ? PLAN_SYSTEM_PROMPT.replace(/^- Escribí en el idioma de las fuentes\..*$/m, `- ${LANGUAGE_RULE[language]}`)
    : PLAN_SYSTEM_PROMPT;
}

export function studyPlanPromptVersion(language?: SummaryLanguage): string {
  return language ? `${STUDY_PLAN_PROMPT_VERSION}+${language}` : STUDY_PLAN_PROMPT_VERSION;
}

/** Texto de una fuente (o de un tramo de páginas) para el prompt. */
export function sourceBlock(n: number, source: PlanSource, firstPage = 1, pages = source.pages, partLabel = ""): string {
  const body = source.paged ? withPageMarkers(pages, firstPage) : pages.join("\n\n");
  const total = source.paged ? ` paginas="${source.pages.length}"` : "";
  return `<fuente n="${n}" titulo="${escapeAttr(source.title)}" tipo="${source.kind}"${total}${partLabel}>\n${body}\n</fuente>`;
}

function linksBlock(links: PlanLink[]): string {
  if (!links.length) return "";
  return `<enlaces_sumados_por_el_alumno>\n${links.map((l) => `- ${l.title}: ${l.url}`).join("\n")}\n</enlaces_sumados_por_el_alumno>`;
}

function instruction(subject: string, extra = ""): string {
  return `Organizá estas fuentes de la materia "${subject}" en módulos, ejercicios, fechas, enlaces y datos de la cursada.${extra}`;
}

/** Corta las fuentes en partes de hasta maxTokens (una fuente larga se parte por páginas). */
export function planParts(sources: PlanSource[], maxTokens: number): string[][] {
  const parts: string[][] = [];
  let current: string[] = [];
  let tokens = 0;
  const push = (block: string) => {
    const t = estimateTokens(block);
    if (current.length && tokens + t > maxTokens) {
      parts.push(current);
      current = [];
      tokens = 0;
    }
    current.push(block);
    tokens += t;
  };
  sources.forEach((source, i) => {
    const whole = sourceBlock(i + 1, source);
    if (estimateTokens(whole) <= maxTokens) return push(whole);
    let first = 0;
    while (first < source.pages.length) {
      let last = first;
      let size = 0;
      while (last < source.pages.length && (last === first || size + estimateTokens(source.pages[last]!) <= maxTokens * 0.95)) {
        size += estimateTokens(source.pages[last]!);
        last++;
      }
      const label = source.paged ? ` tramo="páginas ${first + 1} a ${last}"` : ` tramo="parte"`;
      push(sourceBlock(i + 1, source, first + 1, source.pages.slice(first, last), label));
      first = last;
    }
  });
  if (current.length) parts.push(current);
  return parts;
}

/** Referencia guardada en topics.refs y subject_items.refs. from/to = 0: sin página. */
export interface SourceRef {
  material_id: string;
  from: number;
  to: number;
}

/** Lo que muestra la web de un módulo (ai_outputs.content de un tema generado). */
export interface ModuleContent {
  module: {
    idea_central: string;
    puntos_clave: string[];
    secciones: { titulo: string; resumen: string; ref: SourceRef | null }[];
    glosario: { termino: string; definicion: string }[];
    preguntas: { pregunta: string; respuesta: string }[];
  };
}

/** Resultado del plan (ai_outputs.content del trabajo study_plan). */
export interface PlanContent {
  counts: { modules: number; exercises: number; dates: number; links: number; facts: number };
  sources: string[];
  skipped: { material_id: string; title: string; reason: string }[];
}

export interface OrganizeOptions {
  provider?: SummaryProvider;
  language?: SummaryLanguage;
}

export type StudyPlanResult = Omit<SummaryResult, "summary"> & { plan: StudyPlan };

/**
 * Organiza las fuentes de una materia. Si entran en una llamada, va todo junto;
 * si no, arma un plan parcial por parte y después los une en uno.
 */
export async function organizeSubject(
  subject: string,
  sources: PlanSource[],
  links: PlanLink[] = [],
  opts: OrganizeOptions = {},
): Promise<StudyPlanResult> {
  const provider = opts.provider ?? providerFromEnv();
  const system = planSystemPrompt(opts.language);
  const call = (parts: PromptPart[]) =>
    provider.generate(parts, system, { schema: StudyPlanSchema, maxOutputTokens: PLAN_MAX_OUTPUT_TOKENS });

  const blocks = sources.map((s, i) => sourceBlock(i + 1, s));
  const text = blocks.join("\n\n");
  if (sources.every((s) => s.pages.every((p) => !p.trim()))) {
    throw new SummaryError("Las fuentes no tienen texto para organizar.", "empty");
  }
  const index = sources.map((s, i) => `${i + 1}. ${s.title}`).join("\n");

  if (estimateTokens(text) <= PLAN_SINGLE_CALL_MAX_TOKENS) {
    return finish(
      [await call([{ type: "text", text: [text, linksBlock(links)].filter(Boolean).join("\n\n") }, { type: "text", text: instruction(subject) }])],
      opts.language,
    );
  }

  const parts = planParts(sources, PLAN_PART_MAX_TOKENS);
  const partials: ProviderResult<StudyPlan>[] = [];
  for (const [i, part] of parts.entries()) {
    partials.push(
      await call([
        { type: "text", text: `<indice_de_fuentes>\n${index}\n</indice_de_fuentes>\n\n${part.join("\n\n")}` },
        {
          type: "text",
          text: instruction(
            subject,
            ` Es la parte ${i + 1} de ${parts.length}: organizá solo lo que hay en esta parte, con los números de fuente del índice.`,
          ),
        },
      ]),
    );
  }

  const merged = partials
    .map((p, i) => `<plan_parcial parte="${i + 1}">\n${JSON.stringify(p.summary)}\n</plan_parcial>`)
    .join("\n\n");
  const final = await call([
    { type: "text", text: `<indice_de_fuentes>\n${index}\n</indice_de_fuentes>\n\n${merged}\n\n${linksBlock(links)}` },
    {
      type: "text",
      text: instruction(
        subject,
        " Te paso los planes parciales de cada parte, en orden. Unilos en un único plan: juntá los módulos que sean el mismo, sin repetir ejercicios, fechas ni enlaces, y conservando fuentes y páginas.",
      ),
    },
  ]);
  return finish([...partials, final], opts.language);
}

function finish(calls: ProviderResult<StudyPlan>[], language?: SummaryLanguage): StudyPlanResult {
  const final = calls.at(-1)!;
  const usage = calls.map((c) => c.usage).reduce(addUsage);
  const costUsd = calls.some((c) => c.costUsd === null) ? null : calls.reduce((a, c) => a + (c.costUsd ?? 0), 0);
  return { plan: final.summary, model: final.model, usage, costUsd, promptVersion: studyPlanPromptVersion(language) };
}

function escapeAttr(s: string): string {
  return s.replace(/[<>"&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "&": "&amp;" })[c]!);
}
