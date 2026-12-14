"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@kora/supabase";
import { supabaseAnonKey, supabaseUrl } from "./env";

/** Cliente de Supabase para Client Components. */
export function createClient() {
  return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey);
}
