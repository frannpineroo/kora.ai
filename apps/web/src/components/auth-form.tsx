"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/app/auth-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";

const ACCOUNT_LABELS = [
  ["student", "Alumno/a"],
  ["teacher", "Profesor/a"],
  ["self_learner", "Autodidacta"],
  ["institution_staff", "Institución"],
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

  const [showPassword, setShowPassword] = useState(false);

  if (state.notice) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <MailIcon />
        </span>
        <h2 className="font-display text-[26px] font-normal">Revisá tu correo</h2>
        <p className="text-muted">{state.notice}</p>
        <p className="text-sm text-muted">
          ¿Ya confirmaste?{" "}
          <Link href="/ingresar" className="font-medium text-accent-text hover:underline">
            Ingresá
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      {next && <input type="hidden" name="next" value={next} />}

      {mode === "signup" && (
        <Field label="Nombre y apellido">
          <Input name="full_name" required autoComplete="name" placeholder="Ej.: Ana López" />
        </Field>
      )}

      <Field label="Email">
        <Input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="tu@email.com"
          defaultValue={state.email}
        />
      </Field>

      <Field label="Contraseña" hint={mode === "signup" ? "Mínimo 8 caracteres." : undefined}>
        <span className="relative block">
          <Input
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            className="pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1.5 inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg"
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </span>
      </Field>

      {mode === "signup" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] text-fg-soft">¿Cómo vas a usar kora?</legend>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNT_LABELS.map(([value, label]) => (
              <label
                key={value}
                className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium transition-colors hover:border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
              >
                <input
                  type="radio"
                  name="account_type"
                  value={value}
                  defaultChecked={value === "student"}
                  className="size-4 accent-[var(--accent)]"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {state.error && <Alert>{state.error}</Alert>}

      <Button type="submit" variant="primary" full loading={pending} loadingText="Un momento…">
        {mode === "login" ? "Ingresar" : "Crear cuenta"}
      </Button>

      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            ¿No tenés cuenta?{" "}
            <Link href="/registro" className="font-medium text-accent-text hover:underline">
              Registrate gratis
            </Link>
          </>
        ) : (
          <>
            ¿Ya tenés cuenta?{" "}
            <Link href="/ingresar" className="font-medium text-accent-text hover:underline">
              Ingresá
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

function MailIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}
