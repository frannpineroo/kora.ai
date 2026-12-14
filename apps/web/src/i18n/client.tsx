"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { dictionaries, type Dictionary } from "./dictionaries";

const LocaleContext = createContext<Locale | null>(null);

/** Lo pone el layout con el idioma de la página; los componentes cliente leen los textos con useT(). */
export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  const fromContext = useContext(LocaleContext);
  if (fromContext) return fromContext;
  // Fuera del layout (no debería pasar): el idioma que quedó en <html lang>.
  const fromDocument = typeof document !== "undefined" ? document.documentElement.lang : undefined;
  return isLocale(fromDocument) ? fromDocument : DEFAULT_LOCALE;
}

/** Textos en el idioma actual. */
export function useT(): Dictionary {
  return dictionaries[useLocale()];
}
