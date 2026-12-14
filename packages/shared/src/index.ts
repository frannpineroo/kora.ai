/**
 * Tipos y constantes de dominio compartidos entre web y mobile.
 * Los tipos de filas de la base salen de `@kora/supabase` (generados);
 * acá van los conceptos de producto que no dependen de la base.
 */

export const APP_NAME = "kora.ai";

/** Rol de una persona dentro de un aula. */
export type ClassroomRole = "teacher" | "student";

/** Tipos de material que se pueden subir y resumir. */
export const MATERIAL_KINDS = ["pdf", "doc", "video", "link", "note"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

/** Estado del procesamiento de un material por los agentes de IA. */
export type MaterialStatus = "pending" | "processing" | "ready" | "failed";
