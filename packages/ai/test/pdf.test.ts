import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { cleanPages, extractPdf, isMostlyScanned } from "../src/pdf";

async function makePdf(pages: string[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([595, 842]);
    lines.forEach((line, i) => page.drawText(line, { x: 50, y: 800 - i * 18, size: 11, font }));
  }
  return doc.save();
}

const body = (n: number) => [
  "Universidad de Ejemplo - Biologia Celular",
  `Capitulo ${n}: la celula es la unidad basica de la vida.`,
  `Tema ${n}: las mitocondrias producen la energia que usa la celula mediante la respiracion.`,
  `Ejemplo ${n}: el nucleo guarda el material genetico y controla las funciones de la celula.`,
  `Pagina ${n}`,
];

describe("extractPdf", () => {
  it("extrae el texto de cada página y saca encabezados y pies repetidos", async () => {
    const bytes = await makePdf([body(1), body(2), body(3), body(4)]);
    const pdf = await extractPdf(bytes);
    expect(pdf.totalPages).toBe(4);
    expect(pdf.pages).toHaveLength(4);
    expect(pdf.isScanned).toBe(false);
    expect(pdf.pages[1]).toContain("Capitulo 2");
    expect(pdf.pages[1]).toContain("mitocondrias");
    expect(pdf.pages.join("\n")).not.toContain("Universidad de Ejemplo");
    expect(pdf.pages.join("\n")).not.toMatch(/Pagina \d/);
  });

  it("marca como escaneado un PDF sin texto", async () => {
    const bytes = await makePdf([[], [], ["x"]]);
    const pdf = await extractPdf(bytes);
    expect(pdf.isScanned).toBe(true);
  });
});

describe("cleanPages", () => {
  it("une palabras cortadas con guion y normaliza espacios", () => {
    expect(cleanPages(["La foto-\nsíntesis   ocurre\n\n\n\nen las hojas"])).toEqual([
      "La fotosíntesis ocurre\n\nen las hojas",
    ]);
  });

  it("no toca nada cuando hay menos de 3 páginas", () => {
    expect(cleanPages(["Encabezado\ntexto a", "Encabezado\ntexto b"])).toEqual([
      "Encabezado\ntexto a",
      "Encabezado\ntexto b",
    ]);
  });
});

describe("isMostlyScanned", () => {
  const full = "x".repeat(200);
  it("tolera algunas páginas vacías (portadas, figuras)", () => {
    expect(isMostlyScanned([full, full, full, ""])).toBe(false);
  });
  it("detecta mayoría de páginas sin texto", () => {
    expect(isMostlyScanned([full, "", "", ""])).toBe(true);
  });
});
