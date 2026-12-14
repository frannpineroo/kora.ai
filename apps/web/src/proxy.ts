import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, matchAcceptLanguage } from "@/i18n/config";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * 1. Elige el idioma: cookie kora-locale (la deja el selector de idioma o el login),
 *    si no, el idioma del navegador. La URL no cambia: se reescribe por dentro a
 *    /en/... o /es/..., donde vive app/[lang].
 * 2. /en y /es (por ejemplo, links de anuncios) fijan el idioma y llevan a la ruta sin prefijo.
 * 3. Refresca la sesión de Supabase y protege las rutas privadas.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const prefixed = pathname.match(/^\/(en|es)(\/.*)?$/);
  if (prefixed) {
    const url = request.nextUrl.clone();
    url.pathname = prefixed[2] || "/";
    url.search = search;
    const res = NextResponse.redirect(url);
    setLocaleCookie(res, prefixed[1]);
    return res;
  }

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved) ? saved : matchAcceptLanguage(request.headers.get("accept-language"));

  // Las rutas de API y de auth (Route Handlers) y los archivos no van bajo [lang].
  const isPage = !/^\/(api|auth|_)/.test(pathname) && !/\.[a-z0-9]+$/i.test(pathname);
  const rewriteTo = isPage ? `/${locale}${pathname === "/" ? "" : pathname}` : null;

  const res = await updateSession(request, rewriteTo);
  if (saved !== locale) setLocaleCookie(res, locale);
  return res;
}

function setLocaleCookie(res: NextResponse, locale: string) {
  res.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
}

export const config = {
  matcher: [
    // Todo menos archivos estáticos e imágenes.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
