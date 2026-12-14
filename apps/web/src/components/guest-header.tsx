import { ButtonLink } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";

/** Barra superior para quien no inició sesión (portada pública). */
export function GuestHeader({ t }: { t: Dictionary }) {
  return (
    <header className="mx-auto flex h-20 w-full max-w-[1240px] items-center gap-4 px-5 sm:px-10">
      <Logo />
      <nav aria-label={t.auth.account} className="ml-auto flex items-center gap-2">
        <LanguageSwitch />
        <ButtonLink href="/ingresar" variant="ghost" size="sm">
          {t.auth.login}
        </ButtonLink>
        <ButtonLink href="/registro" variant="primary" size="sm">
          {t.auth.signup}
        </ButtonLink>
      </nav>
    </header>
  );
}
