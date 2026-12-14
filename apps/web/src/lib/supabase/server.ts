import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { Database } from "@kora/supabase";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseAnonKey, supabaseUrl } from "./env";

/** Cliente de Supabase para Server Components, Route Handlers y Server Actions. */
export async function createClient() {
  const cookieStore = await cookies();
  // El cliente lee la hora (vencimiento del token): fuera de los prerenders.
  await io();

  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Llamado desde un Server Component: no puede escribir cookies.
          // Lo resuelve el refresco de sesión en el proxy/middleware.
        }
      },
    },
  });
}
