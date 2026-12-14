import { describe, expect, it } from "vitest";
import { chunkPages, estimateTokens, groupPages, withPageMarkers } from "../src/chunk";

describe("chunkPages", () => {
  it("respeta párrafos y anota la página donde empieza cada fragmento", () => {
    const p = (s: string) => s.repeat(700); // ~200 tokens
    const chunks = chunkPages([`${p("a")}\n\n${p("b")}`, `${p("c")}\n\n${p("d")}`], 450);
    expect(chunks.map((c) => c.page)).toEqual([1, 2]);
    expect(chunks.map((c) => c.index)).toEqual([0, 1]);
    expect(chunks[0]!.content).toContain("aaa");
    expect(chunks[0]!.content).toContain("bbb");
    expect(chunks.every((c) => c.tokenCount <= 450)).toBe(true);
  });

  it("ignora páginas vacías", () => {
    expect(chunkPages(["", "  ", "hola"])).toEqual([{ index: 0, page: 3, content: "hola", tokenCount: 2 }]);
  });
});

describe("withPageMarkers y groupPages", () => {
  it("marca cada página con su número", () => {
    expect(withPageMarkers(["uno", "dos"], 5)).toBe("[[página 5]]\nuno\n\n[[página 6]]\ndos");
  });

  it("agrupa páginas sin pasar el máximo", () => {
    const page = "x".repeat(3500); // 1000 tokens
    const groups = groupPages([page, page, page, page, page], 2000);
    expect(groups.map((g) => [g.firstPage, g.pages.length])).toEqual([[1, 2], [3, 2], [5, 1]]);
    expect(estimateTokens(page)).toBe(1000);
  });
});
