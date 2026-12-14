/**
 * Tipos y constantes de dominio compartidos entre web y mobile.
 * Los enums y filas de la base salen de `@kora/supabase` (generados);
 * acá van atajos y constantes de producto.
 */

export const APP_NAME = "kora.ai";

/** Tipos de cuenta que se eligen al registrarse (options.data.account_type). */
export const ACCOUNT_TYPES = [
  "student",
  "teacher",
  "self_learner",
  "institution_staff",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Tipos de material que se pueden subir y resumir. */
export const MATERIAL_KINDS = [
  "pdf",
  "document",
  "slides",
  "video_file",
  "video_url",
  "link",
  "note",
] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

/** Datos que el registro manda en `options.data` para que el trigger cree el perfil. */
export type SignUpMetadata = {
  full_name: string;
  account_type: AccountType;
  /** Idioma de la interfaz ("en" | "es"); el trigger lo copia a profiles.locale. */
  locale?: string;
};
