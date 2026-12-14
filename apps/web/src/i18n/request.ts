import "server-only";

import { cookies, headers } from "next/headers";
import { isLocale, LOCALE_COOKIE, matchAcceptLanguage, type Locale } from "./config";
import { dictionaries } from "./dictionaries";

/**
 * Idioma de quien hace el pedido, para Server Actions y Route Handlers (ahí no
 * existe el segmento [lang]): la cookie que dejó el proxy o el idioma del navegador.
 */
export async function requestLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return matchAcceptLanguage((await headers()).get("accept-language"));
}

export async function requestT() {
  return dictionaries[await requestLocale()];
}
