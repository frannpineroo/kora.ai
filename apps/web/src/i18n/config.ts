/**
 * Idiomas de la web. El idioma no va en la URL: el proxy lo elige (cookie
 * kora-locale, si no el idioma del navegador) y reescribe por dentro a /es/... o
 * /en/..., así cada página se prerenderiza una vez por idioma.
 */
export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

/** Para quien llega sin cookie y con un navegador en otro idioma: el mercado principal es EE. UU. */
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "kora-locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Nombre de cada idioma en su propio idioma, para el selector. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", es: "Español" };

/** Formato de fechas y números de cada idioma. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-US", es: "es-AR" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Elige el idioma a partir del header Accept-Language ("es-AR,es;q=0.9,en;q=0.8").
 * Respeta el orden y los pesos q; si no hay ninguno soportado, usa el de por defecto.
 */
export function matchAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const ranked = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((x) => x.lang && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return ranked.map((x) => x.lang).find(isLocale) ?? DEFAULT_LOCALE;
}
