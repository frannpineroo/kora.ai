"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "@/i18n/config";
import { requestT } from "@/i18n/request";
import { getSessionUser } from "@/lib/auth";

export type SummaryLanguage = "auto" | Locale;
export type PreferenceState = { error?: string; ok?: boolean };

/** Cambia el idioma de la web: cookie para este navegador y, con sesión, el perfil (para otros dispositivos). */
export async function setLocale(locale: Locale): Promise<PreferenceState> {
  if (!isLocale(locale)) return { error: "invalid locale" };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });

  const { supabase, user } = await getSessionUser();
  if (user) {
    const { error } = await supabase.from("profiles").update({ locale }).eq("id", user.id);
    if (error) return { error: (await requestT()).actions.saveFailed(error.message) };
  }
  return { ok: true };
}

/** Idioma en que se escriben los resúmenes nuevos: "auto" es el mismo idioma del material. */
export async function setSummaryLanguage(value: SummaryLanguage): Promise<PreferenceState> {
  const t = await requestT();
  if (value !== "auto" && !isLocale(value)) return { error: "invalid language" };
  const { supabase, user } = await getSessionUser();
  if (!user) return { error: t.actions.signInRequired };
  const { error } = await supabase.from("profiles").update({ summary_language: value }).eq("id", user.id);
  if (error) return { error: t.actions.saveFailed(error.message) };
  return { ok: true };
}
