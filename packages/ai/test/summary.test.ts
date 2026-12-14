import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { estimateCostUsd } from "../src/pricing";
import { claudeProvider, SummaryError } from "../src/providers";
import {
  SUMMARY_PROMPT_VERSION,
  SYSTEM_PROMPT,
  summarizePages,
  summaryPromptVersion,
  summaryToMarkdown,
  systemPrompt,
  type Summary,
} from "../src/summary";

const summary: Summary = {
  titulo: "La célula",
  idea_central: "La célula es la unidad básica de la vida.",
  puntos_clave: ["Las mitocondrias producen energía."],
  secciones: [{ titulo: "Orgánulos", resumen: "Mitocondrias y núcleo.", paginas: [1, 2] }],
  glosario: [{ termino: "Mitocondria", definicion: "Orgánulo que produce energía." }],
  preguntas_repaso: ["¿Qué hace el núcleo?"],
};

function fakeClient(overrides: Partial<{ stop_reason: string; parsed_output: Summary | null }> = {}) {
  const parse = vi.fn(async (_params: unknown) => ({
    model: "claude-opus-5-5",
    stop_reason: "end_turn",
    parsed_output: summary,
    usage: { input_tokens: 31_000, output_tokens: 3_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    ...overrides,
  }));
  const client = { beta: { messages: { parse } } } as unknown as Anthropic;
  return { client: claudeProvider({ client }), parse };
}

describe("summarizePages con Claude", () => {
  it("hace una sola llamada para documentos cortos y calcula el costo", async () => {
    const { client, parse } = fakeClient();
    const result = await summarizePages(["texto de la página uno", "texto de la página dos"], { provider: client, title: "Bio" });

    expect(parse).toHaveBeenCalledTimes(1);
    const params = parse.mock.calls[0]![0] as Record<string, any>;
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.effort).toBe("low");
    expect(params.fallbacks).toBe("default");
    expect(params.messages[0].content[0].text).toContain("[[página 2]]");
    expect(params.messages[0].content[1].text).toContain('"Bio"');

    expect(result.summary.titulo).toBe("La célula");
    expect(result.costUsd).toBeCloseTo(0.184, 6);
    expect(result.promptVersion).toBe("summary-v1");
  });

  it("resume por partes un documento largo y después une", async () => {
    const { client, parse } = fakeClient();
    const page = "x".repeat(3500 * 50); // ~50.000 tokens por página
    await summarizePages([page, page, page, page], { provider: client });
    // 4 páginas de 50k en partes de 60k = 4 partes + 1 llamada final
    expect(parse).toHaveBeenCalledTimes(5);
    const last = parse.mock.calls[4]![0] as Record<string, any>;
    expect(last.messages[0].content[0].text).toContain("<resumen_parcial");
  });

  it("falla con un error claro si el documento no tiene texto", async () => {
    const { client } = fakeClient();
    await expect(summarizePages(["", " "], { provider: client })).rejects.toBeInstanceOf(SummaryError);
  });

  it("falla si el modelo rechaza el pedido", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", parsed_output: null });
    await expect(summarizePages(["hola"], { provider: client })).rejects.toMatchObject({ code: "refusal" });
  });
});

describe("estimateCostUsd", () => {
  it("usa los precios por modelo", () => {
    const u = { input_tokens: 31_000, output_tokens: 3_000 };
    expect(estimateCostUsd("claude-sonnet-5-5", u)).toBeCloseTo(0.092, 6);
    expect(estimateCostUsd("claude-haiku-5-5", u)).toBeCloseTo(0.0046, 6);
    expect(estimateCostUsd("otro-modelo", u)).toBeNull();
  });

  it("aplica el precio de contexto largo de Haiku 5.5", () => {
    expect(estimateCostUsd("claude-haiku-5-5", { input_tokens: 109_000, output_tokens: 3_000 })).toBeCloseTo(0.062, 6);
  });
});

describe("summaryToMarkdown", () => {
  it("incluye secciones con páginas, glosario y preguntas", () => {
    const md = summaryToMarkdown(summary);
    expect(md).toContain("# La célula");
    expect(md).toContain("## Orgánulos _(pág. 1, 2)_");
    expect(md).toContain("**Mitocondria:**");
    expect(md).toContain("1. ¿Qué hace el núcleo?");
  });
});

describe("idioma del resumen", () => {
  it("sin idioma, pide el mismo idioma del documento y usa la versión de siempre", () => {
    expect(systemPrompt()).toBe(SYSTEM_PROMPT);
    expect(summaryPromptVersion()).toBe(SUMMARY_PROMPT_VERSION);
  });

  it("con idioma, reemplaza la regla de idioma y cambia la versión del prompt", () => {
    const prompt = systemPrompt("en");
    expect(prompt).not.toContain("en el mismo idioma que el documento");
    expect(prompt).toContain("inglés natural de Estados Unidos");
    expect(prompt).toContain("Basate solo en el documento");
    expect(summaryPromptVersion("en")).toBe(`${SUMMARY_PROMPT_VERSION}+en`);
    expect(summaryPromptVersion("es")).not.toBe(summaryPromptVersion("en"));
  });

  it("los encabezados del Markdown van en el idioma pedido", () => {
    const s = { titulo: "T", idea_central: "I", puntos_clave: ["a"], secciones: [{ titulo: "S", resumen: "r", paginas: [2] }], glosario: [{ termino: "x", definicion: "y" }], preguntas_repaso: ["q"] };
    const md = summaryToMarkdown(s, "en");
    expect(md).toContain("## Key points");
    expect(md).toContain("_(p. 2)_");
    expect(md).toContain("## Review questions");
    expect(summaryToMarkdown(s)).toContain("## Puntos clave");
  });
});
