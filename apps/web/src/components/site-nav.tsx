"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/auth-actions";
import { CompassIcon, LogoutIcon } from "@/components/ui/icons";

const LINKS = [
  { href: "/", label: "Inicio", match: (p: string) => p === "/" },
  { href: "/materias", label: "Materias", match: (p: string) => p.startsWith("/materias") || p.startsWith("/temas") },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex items-center gap-1 text-sm font-medium">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            data-tour={l.href === "/materias" ? "nav-materias" : undefined}
            className={`rounded-lg px-3 py-2 transition-colors ${
              active ? "bg-subtle text-fg" : "text-muted hover:bg-subtle hover:text-fg"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

function initials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (email[0] ?? "?").toUpperCase();
}

export function UserMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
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

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        data-tour="user-menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tu cuenta: ${name || email}`}
        onClick={() => setOpen((o) => !o)}
        className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent-text ring-line-strong transition hover:ring-2"
      >
        {initials(name, email)}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-64 animate-pop rounded-xl border border-line-strong bg-raised p-1.5 shadow-pop">
          <div className="border-b border-line px-2.5 pb-2.5 pt-1.5">
            {name && <p className="truncate text-sm font-semibold">{name}</p>}
            <p className="truncate text-[13px] text-muted">{email}</p>
          </div>
          <div className="flex flex-col pt-1.5">
            <Link
              role="menuitem"
              href="/?tour=1"
              onClick={() => {
                setOpen(false);
                // Si ya estamos en el inicio, el tour escucha este evento.
                if (window.location.pathname === "/") window.dispatchEvent(new Event("kora:tour"));
              }}
              className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium hover:bg-hover"
            >
              <CompassIcon size={16} />
              Ver el tour de bienvenida
            </Link>
            <form action={signOut}>
              <button
                role="menuitem"
                type="submit"
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium hover:bg-hover"
              >
                <LogoutIcon size={16} />
                Salir
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
