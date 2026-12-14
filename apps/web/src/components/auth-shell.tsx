import Link from "next/link";
import type { ReactNode } from "react";
import { getT } from "@/i18n/server";
import { HeroArt } from "./hero-art";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";

/** Marco de ingresar y registro: panel ilustrado a la izquierda y el formulario a la derecha. */
export async function AuthShell({
  mode,
  title,
  subtitle,
  children,
}: {
  mode: "login" | "signup";
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const t = await getT();
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-10 flex-1 items-center justify-center rounded-full text-sm font-medium transition-colors ${
        active ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar px-14 py-12 lg:flex">
        <Logo />
        <div className="flex flex-col items-center gap-12">
          <HeroArt t={t} />
          <p className="max-w-md text-center font-display text-[28px] leading-tight tracking-tight">
            {t.landing.titleStart}
            <em className="text-accent-text">{t.landing.titleEmphasis}</em>
            {t.landing.titleEnd}
          </p>
        </div>
        <p className="text-[13px] text-faint">{t.auth.asideTagline}</p>
      </aside>

      <div className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center gap-4">
          <span className="lg:hidden">
            <Logo />
          </span>
          <span className="ml-auto">
            <LanguageSwitch />
          </span>
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-8 py-10">
          <nav aria-label={t.auth.account} className="flex rounded-full border border-line bg-surface p-1">
            {tab("/ingresar", t.auth.login, mode === "login")}
            {tab("/registro", t.auth.signup, mode === "signup")}
          </nav>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-[36px] font-normal leading-[1.1] tracking-tight">{title}</h1>
            <p className="text-[15px] text-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
