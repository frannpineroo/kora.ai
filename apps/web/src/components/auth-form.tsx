"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/app/auth-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { useLocale, useT } from "@/i18n/client";

const ACCOUNT_TYPES = ["student", "teacher", "self_learner", "institution_staff"] as const;

export function AuthForm({
  mode,
  next,
  initialError,
}: {
  mode: "login" | "signup";
  next?: string;
  initialError?: string;
}) {
  const t = useT();
  const a = t.auth;
  const locale = useLocale();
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
        <h2 className="font-display text-[26px] font-normal">{a.checkEmail}</h2>
        <p className="text-muted">{state.notice}</p>
        <p className="text-sm text-muted">
          {a.alreadyConfirmed}{" "}
          <Link href="/ingresar" className="font-medium text-accent-text hover:underline">
            {a.loginLink}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="locale" value={locale} />

      {mode === "signup" && (
        <Field label={a.fullName}>
          <Input name="full_name" required autoComplete="name" placeholder={a.fullNamePlaceholder} />
        </Field>
      )}

      <Field label={a.email}>
        <Input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={a.emailPlaceholder}
          defaultValue={state.email}
        />
      </Field>

      <Field label={a.password} hint={mode === "signup" ? a.passwordHint : undefined}>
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
            aria-label={showPassword ? a.hidePassword : a.showPassword}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1.5 inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg"
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </span>
      </Field>

      {mode === "signup" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] text-fg-soft">{a.howWillYouUse}</legend>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNT_TYPES.map((value) => (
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
                {a.accountTypes[value]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {state.error && <Alert>{state.error}</Alert>}

      {/* En fila: "full" estira a lo ancho; en la columna del form se achicaría a lo alto si falta lugar. */}
      <div className="flex">
        <Button type="submit" variant="primary" full loading={pending} loadingText={t.common.oneMoment}>
          {mode === "login" ? a.login : a.signup}
        </Button>
      </div>

      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            {a.noAccount}{" "}
            <Link href="/registro" className="font-medium text-accent-text hover:underline">
              {a.signupLink}
            </Link>
          </>
        ) : (
          <>
            {a.haveAccount}{" "}
            <Link href="/ingresar" className="font-medium text-accent-text hover:underline">
              {a.loginLink}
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
