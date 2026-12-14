"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { SUBJECT_VIEWS, type SubjectView } from "@/lib/study";

/** Pestañas de la materia: cada sección es una vista propia (?vista=). */
export function SubjectTabs({
  subjectId,
  active,
  counts,
}: {
  subjectId: string;
  active: SubjectView;
  counts: Record<SubjectView, number>;
}) {
  const t = useT().workspace;
  return (
    <nav aria-label={t.tabsLabel} className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-fit gap-1 rounded-full border border-line bg-subtle p-1">
        {SUBJECT_VIEWS.map((view) => {
          const on = view === active;
          return (
            <li key={view}>
              <Link
                href={`/materias/${subjectId}?vista=${view}`}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={`flex h-10 shrink-0 items-center whitespace-nowrap rounded-full px-[18px] text-sm font-medium transition-colors ${
                  on ? "bg-accent text-accent-fg" : "text-muted hover:bg-hover hover:text-fg"
                }`}
              >
                {t.tabs[view]}
                {counts[view] > 0 && <span className={`ml-1.5 ${on ? "opacity-70" : "text-faint"}`}>· {counts[view]}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
