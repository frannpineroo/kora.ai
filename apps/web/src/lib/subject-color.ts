/** Colores de materia: legibles sobre fondo oscuro y claro, distintos en luminosidad. */
const PALETTE = ["#C8F169", "#60A5FA", "#F472B6", "#FBBF24", "#A78BFA", "#34D399", "#FB923C"];

/** Color guardado de la materia o uno estable derivado de su id. */
export function subjectColor(id: string, stored?: string | null): string {
  if (stored && /^#[0-9a-f]{6}$/i.test(stored)) return stored;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
