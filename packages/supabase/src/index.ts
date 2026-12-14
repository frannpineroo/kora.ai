import {
  createClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type { Database, Json } from "./database.types";
export type KoraClient = ReturnType<typeof createKoraClient>;

/** Fila de una tabla pública, por nombre. */
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

/**
 * Crea un cliente de Supabase tipado con el esquema de kora.
 * Cada app pasa su URL, anon key y opciones de auth (storage, etc.).
 */
export function createKoraClient(
  url: string,
  anonKey: string,
  options?: SupabaseClientOptions<"public">,
) {
  if (!url || !anonKey) {
    throw new Error(
      "Faltan las variables de Supabase (URL y anon key). Revisá el .env de la app.",
    );
  }
  return createClient<Database>(url, anonKey, options);
}
