"use client";

import { useMemo, useState } from "react";
import { NotesIllustration } from "@/components/illustrations";
import { EmptyState } from "@/components/ui/feedback";
import { CheckIcon, ChevronDownIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";
import { parseRefs } from "@/lib/study";
import { createClient } from "@/lib/supabase/client";
import { SourceChip } from "./source-chip";
import type { SourceRow, SubjectItem } from "./types";

type Filter = "all" | "pending" | "done";

/**
 * Ejercicios de la materia, agrupados por módulo, para ir tachando.
 * Con `single`, son los de un solo módulo (sin encabezados de grupo).
 */
export function ExercisesView({
  items,
  topics,
  sources,
  single,
}: {
  items: SubjectItem[];
  topics: { id: string; title: string; origin: "ai" | "user" }[];
  sources: Pick<SourceRow, "id" | "title">[];
  single?: boolean;
}) {
  const dict = useT();
  const t = dict.exercises;
  const supabase = useMemo(() => createClient(), []);
  const [done, setDone] = useState(() => new Map(items.map((i) => [i.id, i.done_at])));
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);

  const doneCount = items.filter((i) => done.get(i.id)).length;
  const visible = items.filter((i) => filter === "all" || (filter === "done") === !!done.get(i.id));

  async function toggle(item: SubjectItem) {
    const next = done.get(item.id) ? null : new Date().toISOString();
    setDone((m) => new Map(m).set(item.id, next));
    const { error: err } = await supabase.from("subject_items").update({ done_at: next }).eq("id", item.id);
    if (err) {
      setDone((m) => new Map(m).set(item.id, item.done_at));
      setError(t.saveFailed);
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState illustration={<NotesIllustration />} title={t.emptyTitle}>
        {single ? t.emptyModule : t.emptyBody}
      </EmptyState>
    );
  }

  const modules = topics.filter((tp) => tp.origin === "ai");
  const groups = single
    ? [{ id: "all", title: "", index: 0, items: visible }]
    : [
        ...topics.map((tp) => ({
          id: tp.id,
          title: tp.title,
          index: modules.indexOf(tp as (typeof modules)[number]) + 1,
          items: visible.filter((i) => i.topic_id === tp.id),
        })),
        { id: "none", title: t.otherGroup, index: 0, items: visible.filter((i) => !topics.some((tp) => tp.id === i.topic_id)) },
      ].filter((g) => g.items.length > 0);

  const filters: [Filter, string][] = [
    ["all", t.filterAll],
    ["pending", t.filterPending(items.length - doneCount)],
    ["done", t.filterDone(doneCount)],
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t.filterLabel} className="flex flex-wrap gap-1.5">
          {filters.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`h-9 rounded-full px-4 text-[13.5px] transition-colors ${
                filter === key ? "bg-fg font-semibold text-bg" : "border border-line-strong text-fg-soft hover:bg-hover"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[13.5px] text-muted">{t.summary(doneCount, items.length)}</span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}

      {groups.length === 0 && <p className="py-6 text-center text-sm text-muted">{t.noneInFilter}</p>}

      {groups.map((g, gi) => {
        const total = items.filter((i) => (g.id === "all" ? true : g.id === "none" ? !topics.some((tp) => tp.id === i.topic_id) : i.topic_id === g.id));
        const groupDone = total.filter((i) => done.get(i.id)).length;
        const list = (
          <ol className="flex flex-col">
            {g.items.map((item) => (
              <Exercise
                key={item.id}
                item={item}
                number={total.indexOf(item) + 1}
                done={!!done.get(item.id)}
                sources={sources}
                onToggle={() => void toggle(item)}
              />
            ))}
          </ol>
        );
        if (single) return <section key={g.id} className="overflow-hidden rounded-[24px] border border-line bg-surface">{list}</section>;
        return (
          <details key={g.id} open={gi < 2} className="group overflow-hidden rounded-[24px] border border-line bg-surface">
            <summary className="flex cursor-pointer list-none items-center gap-3.5 px-5 py-4 [&::-webkit-details-marker]:hidden">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-s-cover font-display text-[15px] italic text-s">
                {g.index || "·"}
              </span>
              <h2 className="min-w-0 flex-1 truncate font-display text-[19px]">{g.title}</h2>
              <span className="text-[13px] text-muted">{t.progress(groupDone, total.length)}</span>
              <span className="hidden h-[5px] w-20 overflow-hidden rounded-full bg-line sm:block" aria-hidden="true">
                <span className="block h-full rounded-full bg-s" style={{ width: `${(groupDone / total.length) * 100}%` }} />
              </span>
              <ChevronDownIcon className="shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-line">{list}</div>
          </details>
        );
      })}
    </div>
  );
}

function Exercise({
  item,
  number,
  done,
  sources,
  onToggle,
}: {
  item: SubjectItem;
  number: number;
  done: boolean;
  sources: Pick<SourceRow, "id" | "title">[];
  onToggle: () => void;
}) {
  const dict = useT();
  const t = dict.exercises;
  const [hint, setHint] = useState(false);
  const ref = parseRefs(item.refs)[0];
  const level = item.difficulty ?? 0;

  return (
    <li className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0">
      <div className="flex items-start gap-4">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={t.markDone(number)}
          onClick={onToggle}
          className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg transition-colors ${
            done ? "bg-s text-bg" : "border-[1.5px] border-line-strong hover:border-s"
          }`}
        >
          {done && <CheckIcon size={14} />}
        </button>
        <span className="w-12 shrink-0 pt-px font-display text-base italic text-s">{t.number(number)}</span>
        <p className={`min-w-0 flex-1 whitespace-pre-line text-[14.5px] leading-relaxed ${done ? "text-faint line-through" : "text-fg"}`}>
          {item.title}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[104px] max-sm:pl-10">
        {level > 0 && (
          <span className="flex items-center gap-1 pr-1" title={t.difficulty(level)}>
            <span className="sr-only">{t.difficulty(level)}</span>
            {[1, 2, 3].map((n) => (
              <span key={n} aria-hidden="true" className={`size-[7px] rounded-full ${n <= level ? "bg-s" : "bg-line-strong"}`} />
            ))}
          </span>
        )}
        {ref && <SourceChip sourceRef={ref} sources={sources} t={dict} />}
        {item.body && (
          <button
            type="button"
            aria-expanded={hint}
            onClick={() => setHint((h) => !h)}
            className="h-7 rounded-full border border-line-strong px-3 text-[12.5px] text-fg-soft transition-colors hover:bg-hover"
          >
            {hint ? t.hideHint : t.showHint}
          </button>
        )}
      </div>
      {hint && item.body && (
        <p className="ml-[104px] rounded-2xl bg-subtle px-4 py-3 text-[14px] leading-relaxed text-fg-soft max-sm:ml-10">{item.body}</p>
      )}
    </li>
  );
}
