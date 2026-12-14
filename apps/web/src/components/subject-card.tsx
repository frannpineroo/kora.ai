"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import type { SubjectColor } from "@/lib/subject-color";

/** Portada de materia: color propio y la inicial en Fraunces, como la tapa de un cuaderno. */
export function SubjectCover({ name, color, className = "" }: { name: string; color: SubjectColor; className?: string }) {
  const initial = name.trim()[0]?.toUpperCase() ?? "·";
  return (
    <div data-subject={color} aria-hidden="true" className={`relative overflow-hidden bg-s-cover ${className}`}>
      <span className="absolute -right-12 -top-16 size-44 rounded-full border border-s opacity-30" />
      <span className="absolute -bottom-14 right-16 size-28 rounded-full border border-s opacity-20" />
      <span className="absolute bottom-3 left-6 font-display text-[64px] italic leading-none text-s">{initial}</span>
    </div>
  );
}

export function SubjectCard({
  id,
  name,
  color,
  topics,
  materials,
}: {
  id: string;
  name: string;
  color: SubjectColor;
  topics: number;
  materials: number;
}) {
  const t = useT();
  return (
    <Link
      href={`/materias/${id}`}
      data-subject={color}
      className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-surface transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong"
    >
      <SubjectCover name={name} color={color} className="h-[132px]" />
      <span className="flex flex-1 flex-col gap-2 px-5 pb-5 pt-[18px]">
        <span className="font-display text-xl leading-tight">{name}</span>
        <span className="mt-auto text-[13px] text-muted">
          {t.count.modules(topics)} · {t.count.sources(materials)}
        </span>
      </span>
    </Link>
  );
}
