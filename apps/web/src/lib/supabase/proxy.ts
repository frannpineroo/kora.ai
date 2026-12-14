import { createServerClient } from "@supabase/ssr";
import type { Database } from "@kora/supabase";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "./env";

/** Rutas que piden sesión: sin usuario, se manda a /ingresar. */
const PRIVATE_PREFIXES = ["/materias", "/temas"];
/** Rutas de invitado: con sesión, se manda a /materias. */
const GUEST_ONLY = ["/ingresar", "/registro"];

/**
 * Refresca la sesión de Supabase en cada request (los Server Components
 * no pueden escribir cookies) y protege las rutas privadas.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // No meter código entre createServerClient y getClaims: puede cerrar sesiones al azar.
  // getClaims valida el token localmente (con las claves públicas del proyecto) y lo
  // refresca si venció, sin un viaje a Supabase en cada navegación.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const { pathname, search } = request.nextUrl;

  if (!user && PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = "/ingresar";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithCookies(url, response);
  }

  if (user && GUEST_ONLY.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/materias";
    url.search = "";
    return redirectWithCookies(url, response);
  }

  return response;
}

function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}
