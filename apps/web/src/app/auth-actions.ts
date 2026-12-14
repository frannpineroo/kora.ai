"use server";

import { ACCOUNT_TYPES, type AccountType, type SignUpMetadata } from "@kora/shared";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { requestLocale, requestT } from "@/i18n/request";
import { safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; notice?: string; email?: string };

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const t = await requestT();
  if (!email || !password) return { error: t.auth.errors.missingLogin, email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: translate(t, error.code, error.message), email };

  // El idioma elegido en la cuenta sigue a la persona en cualquier navegador.
  const { data: profile } = await supabase.from("profiles").select("locale").eq("id", data.user.id).maybeSingle();
  if (isLocale(profile?.locale)) {
    (await cookies()).set(LOCALE_COOKIE, profile.locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
  }

  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const rawType = String(formData.get("account_type") ?? "");
  const accountType: AccountType = (ACCOUNT_TYPES as readonly string[]).includes(rawType)
    ? (rawType as AccountType)
    : "student";
  const rawLocale = formData.get("locale");
  const locale = isLocale(rawLocale) ? rawLocale : await requestLocale();
  const t = await requestT();

  if (!fullName || !email || !password) return { error: t.auth.errors.missingFields, email };
  if (password.length < 8) return { error: t.auth.errors.shortPassword, email };

  // El trigger de alta guarda el idioma en el perfil (profiles.locale).
  const metadata: SignUpMetadata = { full_name: fullName, account_type: accountType, locale };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: metadata,
      emailRedirectTo: `${await origin()}/auth/confirm?next=/`,
    },
  });
  if (error) return { error: translate(t, error.code, error.message), email };

  // Con "Confirm email" apagado en Supabase, la sesión ya viene creada.
  if (data.session) redirect("/");

  return {
    notice: t.auth.confirmSent(email),
    email,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

async function origin(): Promise<string> {
  const h = await headers();
  const fromHeader = h.get("origin");
  if (fromHeader) return fromHeader;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

function translate(t: Dictionary, code: string | undefined, message: string): string {
  const e = t.auth.errors;
  switch (code) {
    case "invalid_credentials":
      return e.invalidCredentials;
    case "email_not_confirmed":
      return e.emailNotConfirmed;
    case "user_already_exists":
    case "email_exists":
      return e.userExists;
    case "weak_password":
      return e.weakPassword;
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return e.rateLimited;
    case "signup_disabled":
      return e.signupDisabled;
    default:
      return e.generic(message);
  }
}
