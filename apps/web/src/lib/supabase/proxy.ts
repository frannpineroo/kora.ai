import { createServerClient } from "@supabase/ssr";
import type { Database } from "@kora/supabase";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "./env";

/** Rutas que piden sesión: sin usuario, se manda a /ingresar. */
const PRIVATE_PREFIXES = ["/materias", "/temas", "/preferencias"];
/** Rutas de invitado: con sesión, se manda al inicio. */
const GUEST_ONLY = ["/ingresar", "/registro"];

/**
 * Refresca la sesión de Supabase en cada request (los Server Components
 * no pueden escribir cookies) y protege las rutas privadas.
 * rewriteTo: ruta interna a servir (la versión con idioma, /en/...); null para seguir de largo.
 */
export async function updateSession(request: NextRequest, rewriteTo: string | null = null) {
  const pass = () => {
    if (!rewriteTo) return NextResponse.next({ request });
    const url = request.nextUrl.clone();
    url.pathname = rewriteTo;
    return NextResponse.rewrite(url, { request });
  };
  let response = pass();

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = pass();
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
    url.pathname = "/";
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
