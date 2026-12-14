import { lang } from "next/root-params";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { dictionaries } from "./dictionaries";

/** Idioma de la página que se está renderizando (segmento [lang], lo pone el proxy). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Textos de la página actual, para Server Components. */
export async function getT() {
  return dictionaries[await getLocale()];
}
