"use server";

import { ACCOUNT_TYPES, type AccountType, type SignUpMetadata } from "@kora/shared";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; notice?: string; email?: string };

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Completá el email y la contraseña.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: translate(error.code, error.message), email };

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

  if (!fullName || !email || !password) return { error: "Completá todos los campos.", email };
  if (password.length < 8) return { error: "La contraseña tiene que tener al menos 8 caracteres.", email };

  const metadata: SignUpMetadata = { full_name: fullName, account_type: accountType };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: metadata,
      emailRedirectTo: `${await origin()}/auth/confirm?next=/materias`,
    },
  });
  if (error) return { error: translate(error.code, error.message), email };

  // Con "Confirm email" apagado en Supabase, la sesión ya viene creada.
  if (data.session) redirect("/materias");

  return {
    notice: `Te mandamos un mail a ${email}. Abrí el link para confirmar tu cuenta y vas a entrar directo.`,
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

function translate(code: string | undefined, message: string): string {
  switch (code) {
    case "invalid_credentials":
      return "Email o contraseña incorrectos.";
    case "email_not_confirmed":
      return "Todavía no confirmaste tu email. Buscá el mail de kora.ai en tu bandeja (o en spam).";
    case "user_already_exists":
    case "email_exists":
      return "Ya hay una cuenta con ese email. Probá ingresar.";
    case "weak_password":
      return "La contraseña es muy débil. Usá al menos 8 caracteres combinando letras y números.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.";
    case "signup_disabled":
      return "El registro está desactivado por ahora.";
    default:
      return `No se pudo completar: ${message}`;
  }
}
