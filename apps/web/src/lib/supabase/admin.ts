import "server-only";

import type { Database } from "@kora/supabase";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

/** Cliente con la clave secreta: saltea RLS. Solo para tareas del backend, nunca con datos sin validar. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient<Database>(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
