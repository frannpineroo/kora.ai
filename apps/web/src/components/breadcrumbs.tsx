"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";

/** Ruta de navegación: "Materias / Análisis Matemático I". */
export function Breadcrumbs({ items }: { items: { href: string; label: string }[] }) {
  const t = useT();
  return (
    <nav aria-label={t.common.breadcrumbs} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      {items.map((item, i) => (
        <span key={item.href} className="flex min-w-0 items-center gap-2">
          {i > 0 && <span className="text-faint" aria-hidden="true">/</span>}
          <Link href={item.href} className="truncate text-muted transition-colors hover:text-fg">
            {item.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}
