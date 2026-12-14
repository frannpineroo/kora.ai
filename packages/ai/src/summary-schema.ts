import { z } from "zod";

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
