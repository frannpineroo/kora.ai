"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";

/** Trazado de la marca (K de bloques), en una grilla de 64 × 64. */
export const KORA_MARK_PATH =
  "M9 11.5Q9 8 12.5 8H21.5Q25 8 25 11.5V52.5Q25 56 21.5 56H12.5Q9 56 9 52.5ZM27 11.5Q27 8 30.5 8H52.5Q56 8 56 8.5Q56 9 53.59 11.53L38.41 27.47Q36 30 32.5 30H30.5Q27 30 27 26.5ZM27 37.5Q27 34 30.5 34H33.5Q37 34 39.47 36.47L53.53 50.53Q56 53 56 54.5Q56 56 52.5 56H44.5Q41 56 38.53 53.53L29.47 44.47Q27 42 27 38.5Z";

/** La K de kora sola. Toma el color del texto (currentColor). */
export function KoraMark({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="8 7 49 50"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d={KORA_MARK_PATH} fill="currentColor" />
    </svg>
  );
}

/** Marca + palabra "kora", con enlace al inicio. */
export function Logo({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <Link
      href="/"
      aria-label={t.common.logoLabel}
      className={`inline-flex items-center gap-[0.38em] rounded-md font-display text-[26px] font-medium leading-none tracking-tight text-fg ${className}`}
    >
      <KoraMark className="h-[0.92em] w-auto shrink-0" />
      <span className="-translate-y-[0.04em]">kora</span>
    </Link>
  );
}
