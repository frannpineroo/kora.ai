"use client";

import { useTransition } from "react";
import { setLocale } from "@/app/preferences-actions";
import { useLocale, useT } from "@/i18n/client";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";

/**
 * Selector de idioma en pastilla (English | Español). Guarda la cookie (y el perfil,
 * si hay sesión) y recarga: cada idioma es otra versión de la página.
 */
export function LanguageSwitch({ full = false }: { full?: boolean }) {
  const locale = useLocale();
  const t = useT();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale || pending) return;
    startTransition(async () => {
      await setLocale(next);
      window.location.reload();
    });
  }

  return (
    <div
      role="radiogroup"
      aria-label={t.nav.language}
      aria-busy={pending}
      className={`grid grid-cols-2 gap-1 rounded-full bg-sidebar p-1 ${full ? "w-full" : "w-fit border border-line"} ${
        pending ? "opacity-70" : ""
      }`}
    >
      {LOCALES.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          lang={value}
          aria-checked={locale === value}
          onClick={() => choose(value)}
          className={`h-8 rounded-full px-3 text-xs font-medium transition-colors ${
            locale === value ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg"
          }`}
        >
          {full ? LOCALE_NAMES[value] : value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
