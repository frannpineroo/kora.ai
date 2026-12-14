import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email?: string; name?: string; accountType?: string };

/**
 * Usuario de la sesión, o null. Usa getClaims: valida el JWT sin ir a Supabase
 * (el proxy ya lo refrescó), así cada página no suma un viaje de red.
 */
export async function getSessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  const user: SessionUser | null = c
    ? {
        id: c.sub,
        email: c.email,
        name: (c.user_metadata?.full_name as string | undefined) || undefined,
        accountType: (c.user_metadata?.account_type as string | undefined) || undefined,
      }
    : null;
  return { supabase, user };
}

/** Devuelve el usuario con sesión o manda a /ingresar. */
export async function requireUser() {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect("/ingresar");
  return { supabase, user };
}

/** Solo acepta rutas internas para no redirigir a otro sitio. */
export function safeNext(value: FormDataEntryValue | string | null | undefined): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
