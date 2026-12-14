import mammoth from "mammoth";

/**
 * Texto de un documento de Word (.docx). Word no guarda páginas: se devuelve
 * cortado en bloques de ~maxChars respetando párrafos, para el prompt y los fragmentos.
 */
export async function extractDocx(bytes: Uint8Array, maxChars = 6000): Promise<string[]> {
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  const paragraphs = value
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const blocks: string[] = [];
  let current = "";
  for (const p of paragraphs) {
    if (current && current.length + p.length > maxChars) {
      blocks.push(current);
      current = "";
    }
    current = current ? `${current}\n\n${p}` : p;
  }
  if (current) blocks.push(current);
  return blocks;
}
