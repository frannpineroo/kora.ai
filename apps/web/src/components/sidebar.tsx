"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/auth-actions";
import { createSubject } from "@/app/materias/actions";
import { CreateDialog } from "@/components/create-dialog";
import { CloseIcon, CompassIcon, DotsIcon, LogoutIcon, PlusIcon, SettingsIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";

type SidebarSubject = { id: string; name: string; color: string };

type Theme = "system" | "light" | "dark";
const THEME_KEY = "kora-tema";

function initials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (email[0] ?? "?").toUpperCase();
}

export function Sidebar({
  name,
  email,
  accountType,
  subjects,
  consultas = [],
}: {
  name: string;
  email: string;
  accountType?: string;
  subjects: SidebarSubject[];
  consultas?: { id: string; title: string }[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      {/* Celular y tablet: barra superior con botón de menú. */}
      <div className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-sidebar/95 px-5 backdrop-blur lg:hidden">
        <Logo className="text-[24px]" />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.nav.openMenu}
          aria-expanded={open}
          className="ml-auto inline-flex size-11 items-center justify-center rounded-full text-fg hover:bg-hover"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>

      {open && <div className="fixed inset-0 z-40 bg-[var(--overlay)] lg:hidden" onClick={close} aria-hidden="true" />}

      <aside
        aria-label={t.nav.navigation}
        className={`fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col gap-7 overflow-y-auto border-r border-line bg-sidebar px-4 pb-4 pt-6 transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-[264px] lg:shrink-0 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center px-2.5">
          <Logo />
          <button
            type="button"
            onClick={close}
            aria-label={t.nav.closeMenu}
            className="ml-auto inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-hover lg:hidden"
          >
            <CloseIcon />
          </button>
        </div>

        <MainNav onNavigate={close} />

        <div className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-xs font-semibold text-faint">{t.nav.subjectsHeading}</p>
          <SubjectLinks subjects={subjects} onNavigate={close} />
          <CreateDialog
            action={createSubject}
            name="name"
            label={t.newSubject.label}
            placeholder={t.newSubject.placeholder}
            title={t.newSubject.title}
            description={t.newSubject.description}
            triggerLabel={t.newSubject.trigger}
            submitLabel={t.newSubject.submit}
            trigger={(openDialog) => (
              <button
                type="button"
                onClick={openDialog}
                className="flex h-9 items-center gap-3 rounded-full px-3 text-left text-sm font-medium text-muted transition-colors hover:bg-hover hover:text-fg"
              >
                <PlusIcon size={14} />
                {t.newSubject.trigger}
              </button>
            )}
          />
        </div>

        <RecentConsultas consultas={consultas} onNavigate={close} />

        <UserCard name={name} email={email} accountType={accountType} />
      </aside>
    </>
  );
}

function NavItem({
  href,
  active,
  icon,
  children,
  onNavigate,
  tour,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  children: ReactNode;
  onNavigate: () => void;
  tour?: string;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      data-tour={tour}
      aria-current={active ? "page" : undefined}
      className={`flex h-10 items-center gap-3 rounded-full px-3 text-sm font-medium transition-colors ${
        active ? "bg-raised text-fg" : "text-muted hover:bg-hover hover:text-fg"
      }`}
    >
      {icon}
      {children}
    </Link>
  );
}

function MainNav({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  const t = useT();
  const icon = (d: string) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
  return (
    <nav aria-label={t.nav.main} className="flex flex-col gap-0.5">
      <NavItem href="/" active={pathname === "/"} onNavigate={onNavigate} icon={icon("M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z")}>
        {t.nav.home}
      </NavItem>
      <NavItem
        href="/materias"
        tour="nav-materias"
        active={pathname.startsWith("/materias") || pathname.startsWith("/temas")}
        onNavigate={onNavigate}
        icon={icon("M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2.5z")}
      >
        {t.nav.subjects}
      </NavItem>
      <NavItem
        href="/consultas"
        active={pathname.startsWith("/consultas")}
        onNavigate={onNavigate}
        icon={icon("M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM9 10h6M9 14h4")}
      >
        {t.nav.consultas}
      </NavItem>
      <span className="flex h-10 cursor-default items-center gap-3 rounded-full px-3 text-sm font-medium text-faint" title={t.nav.soonHint}>
        {icon("M3 9l9-5 9 5-9 5zM7 11.5V16c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5")}
        {t.nav.classrooms}
        <span className="ml-auto rounded-full border border-line-strong px-2 py-px text-[11px] font-semibold text-muted">{t.nav.soon}</span>
      </span>
    </nav>
  );
}

function RecentConsultas({ consultas, onNavigate }: { consultas: { id: string; title: string }[]; onNavigate: () => void }) {
  const pathname = usePathname();
  const t = useT();
  if (!consultas.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="px-3 pb-1 text-xs font-semibold text-faint">{t.consultas.recentHeading}</p>
      <ul className="flex flex-col gap-0.5">
        {consultas.map((c) => {
          const active = pathname === `/consultas/${c.id}`;
          return (
            <li key={c.id}>
              <Link
                href={`/consultas/${c.id}`}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`block truncate rounded-2xl px-3 py-2 text-[13px] transition-colors ${
                  active ? "bg-surface text-fg" : "text-muted hover:bg-hover hover:text-fg"
                }`}
              >
                {c.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SubjectLinks({ subjects, onNavigate }: { subjects: SidebarSubject[]; onNavigate: () => void }) {
  const pathname = usePathname();
  const t = useT();
  if (!subjects.length) {
    return <p className="px-3 py-1 text-[13px] text-faint">{t.nav.noSubjects}</p>;
  }
  return (
    <ul className="flex flex-col gap-0.5">
      {subjects.map((s) => {
        const active = pathname === `/materias/${s.id}`;
        return (
          <li key={s.id} data-subject={s.color}>
            <Link
              href={`/materias/${s.id}`}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex h-9 items-center gap-3 rounded-full px-3 text-sm transition-colors ${
                active ? "bg-surface font-medium text-fg" : "text-fg-soft hover:bg-hover"
              }`}
            >
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] bg-s" />
              <span className="truncate">{s.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function UserCard({ name, email, accountType }: { name: string; email: string; accountType?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("system");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function applyTheme(t: Theme) {
    setTheme(t);
    saveTheme(t);
  }

  return (
    <div ref={root} className="relative mt-auto">
      {open && (
        <div role="menu" className="absolute bottom-[calc(100%+8px)] left-0 right-0 z-50 animate-pop rounded-2xl border border-line-strong bg-raised p-1.5 shadow-pop">
          <div className="border-b border-line px-3 pb-2.5 pt-1.5">
            <p className="truncate text-[13px] text-muted">{email}</p>
          </div>
          <div className="px-3 pb-1 pt-3">
            <p className="pb-2 text-xs font-semibold text-faint">{t.nav.appearance}</p>
            <div role="radiogroup" aria-label={t.nav.appearance} className="grid grid-cols-3 gap-1 rounded-full bg-sidebar p-1">
              {(
                [
                  ["system", t.nav.themeAuto],
                  ["light", t.nav.themeLight],
                  ["dark", t.nav.themeDark],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={theme === value}
                  onClick={() => applyTheme(value)}
                  className={`h-8 rounded-full text-xs font-medium transition-colors ${
                    theme === value ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="px-3 pb-1 pt-3">
            <p className="pb-2 text-xs font-semibold text-faint">{t.nav.language}</p>
            <LanguageSwitch full />
          </div>
          <div className="flex flex-col pt-1.5">
            <Link
              role="menuitem"
              href="/preferencias"
              onClick={() => setOpen(false)}
              className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium hover:bg-hover"
            >
              <SettingsIcon size={16} />
              {t.nav.preferences}
            </Link>
            <Link
              role="menuitem"
              href="/?tour=1"
              onClick={() => {
                setOpen(false);
                if (window.location.pathname === "/") window.dispatchEvent(new Event("kora:tour"));
              }}
              className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium hover:bg-hover"
            >
              <CompassIcon size={16} />
              {t.nav.tour}
            </Link>
            <form action={signOut}>
              <button
                role="menuitem"
                type="submit"
                className="flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium hover:bg-hover"
              >
                <LogoutIcon size={16} />
                {t.nav.signOut}
              </button>
            </form>
          </div>
        </div>
      )}
      <button
        type="button"
        data-tour="user-menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setTheme(readTheme());
          setOpen((o) => !o);
        }}
        className="flex w-full items-center gap-3 rounded-[18px] border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent-text">
          {initials(name, email)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-semibold">{name || email}</span>
          <span className="text-xs text-muted">{t.accountTypes[accountType ?? ""] ?? t.nav.myAccount}</span>
        </span>
        <DotsIcon size={16} className="shrink-0 text-muted" />
      </button>
    </div>
  );
}

/** Guarda el tema elegido y lo aplica en <html> (el script del <head> lo lee al cargar). */
function saveTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {}
  const root = document.documentElement;
  if (t === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
}
