"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, type AuthState } from "@/app/auth-actions";

const input =
  "w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 outline-none focus:border-black/40 dark:border-white/20 dark:focus:border-white/50";
const button =
  "w-full rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900";

const ACCOUNT_LABELS = [
  ["student", "Alumno/a"],
  ["teacher", "Profesor/a"],
  ["self_learner", "Autodidacta"],
  ["institution_staff", "Personal de una institución"],
] as const;

export function AuthForm({
  mode,
  next,
  initialError,
}: {
  mode: "login" | "signup";
  next?: string;
  initialError?: string;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "login" ? signIn : signUp,
    { error: initialError },
  );

  if (state.notice) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-black/10 p-5 dark:border-white/15">
        <p className="font-medium">Revisá tu correo</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{state.notice}</p>
        <p className="text-sm text-zinc-500">
          ¿Ya confirmaste?{" "}
          <Link href="/ingresar" className="underline">
            Ingresá
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}

      {mode === "signup" && (
        <label className="flex flex-col gap-1.5 text-sm">
          Nombre y apellido
          <input name="full_name" required autoComplete="name" className={input} />
        </label>
      )}

      <label className="flex flex-col gap-1.5 text-sm">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          className={input}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        Contraseña
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          className={input}
        />
      </label>

      {mode === "signup" && (
        <label className="flex flex-col gap-1.5 text-sm">
          ¿Cómo vas a usar kora.ai?
          <select name="account_type" defaultValue="student" className={input}>
            {ACCOUNT_LABELS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}

      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className={button}>
        {pending ? "Un momento…" : mode === "login" ? "Ingresar" : "Crear cuenta"}
      </button>

      <p className="text-center text-sm text-zinc-500">
        {mode === "login" ? (
          <>
            ¿No tenés cuenta?{" "}
            <Link href="/registro" className="underline">
              Registrate
            </Link>
          </>
        ) : (
          <>
            ¿Ya tenés cuenta?{" "}
            <Link href="/ingresar" className="underline">
              Ingresá
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
