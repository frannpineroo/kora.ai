/**
 * Colores de materia (definidos en globals.css con [data-subject]). Tonos apagados que
 * combinan con el azul noche y funcionan en modo claro y oscuro.
 */
export const SUBJECT_COLORS = ["celeste", "turquesa", "arena", "salvia", "pizarra", "niebla"] as const;
export type SubjectColor = (typeof SUBJECT_COLORS)[number];

/** Color guardado de la materia, o uno estable derivado de su id. */
export function subjectColor(id: string, stored?: string | null): SubjectColor {
  if (stored && (SUBJECT_COLORS as readonly string[]).includes(stored)) return stored as SubjectColor;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS[h % SUBJECT_COLORS.length];
}
