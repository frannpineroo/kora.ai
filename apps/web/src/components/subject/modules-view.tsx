import Link from "next/link";
import { CreateDialog } from "@/components/create-dialog";
import { NotesIllustration } from "@/components/illustrations";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { CalendarIcon, ChevronRightIcon, PlusIcon } from "@/components/ui/icons";
import { getLocale, getT } from "@/i18n/server";
import { INTL_LOCALE } from "@/i18n/config";
import { daysUntil, parseRefs } from "@/lib/study";
import { createTopic } from "@/app/materias/actions";
import { SourceChip } from "./source-chip";
import type { SourceRow, SubjectItem, TopicRow } from "./types";

/** Módulos de la materia: los que armó la IA y, abajo, los temas creados a mano. */
export async function ModulesView({
  subjectId,
  subjectName,
  topics,
  sources,
  upcoming,
  planReady,
}: {
  subjectId: string;
  subjectName: string;
  topics: TopicRow[];
  sources: SourceRow[];
  upcoming: SubjectItem[];
  planReady: boolean;
}) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const m = t.modules;
  const modules = topics.filter((tp) => tp.origin === "ai");
  const own = topics.filter((tp) => tp.origin === "user");
  const dateFormat = new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

  const topicDialog = (
    <CreateDialog
      action={createTopic}
      name="title"
      label={t.subject.topicLabel}
      placeholder={t.subject.topicPlaceholder}
      title={t.subject.newTopic}
      description={t.subject.topicDescription(subjectName)}
      triggerLabel={t.subject.newTopic}
      submitLabel={t.subject.createTopic}
      variant="secondary"
      hidden={{ subject_id: subjectId }}
    />
  );

  if (topics.length === 0) {
    return (
      <EmptyState
        illustration={<NotesIllustration />}
        title={m.emptyTitle}
        action={
          <ButtonLink href={`/materias/${subjectId}?vista=fuentes`} variant="primary">
            {m.emptyAction}
          </ButtonLink>
        }
      >
        {m.emptyBody}
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {upcoming.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {upcoming.map((d) => (
            <li key={d.id}>
              <Link
                href={`/materias/${subjectId}?vista=fechas`}
                className="flex items-center gap-3.5 rounded-[20px] border border-line bg-surface px-4 py-3.5 transition-colors hover:border-line-strong hover:bg-raised"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-s-cover text-s">
                  <CalendarIcon size={18} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14.5px] font-medium">{d.title}</span>
                  <span className="text-[13px] text-muted">
                    {dateFormat.format(new Date(`${d.due_on}T00:00:00Z`))} · {t.dates.inDays(daysUntil(d.due_on!))}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {modules.length > 0 && (
        <ol className="grid gap-4 lg:grid-cols-2">
          {modules.map((tp, i) => (
            <li key={tp.id}>
              <ModuleCard topic={tp} index={i + 1} sources={sources} t={t} />
            </li>
          ))}
        </ol>
      )}

      {(own.length > 0 || modules.length > 0) && (
        <section aria-labelledby="tus-temas" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <h2 id="tus-temas" className="font-display text-[24px] tracking-tight">
                {modules.length > 0 ? m.ownTopics : t.subject.topicsHeading}
              </h2>
              {modules.length > 0 && own.length === 0 && <p className="text-sm text-muted">{m.ownTopicsHint}</p>}
            </div>
            {topicDialog}
          </div>
          {own.length > 0 && (
            <ol className="grid gap-4 lg:grid-cols-2">
              {own.map((tp) => (
                <li key={tp.id}>
                  <ModuleCard topic={tp} sources={sources} t={t} />
                </li>
              ))}
            </ol>
          )}
          {modules.length === 0 && !planReady && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <PlusIcon size={15} />
              {m.organizeHint}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function ModuleCard({
  topic,
  index,
  sources,
  t,
}: {
  topic: TopicRow;
  index?: number;
  sources: SourceRow[];
  t: Awaited<ReturnType<typeof getT>>;
}) {
  const refs = parseRefs(topic.refs);
  const progress = topic.exercises ? Math.round((topic.exercisesDone / topic.exercises) * 100) : null;
  const counts = [
    topic.terms ? t.count.terms(topic.terms) : null,
    topic.questions ? t.count.questions(topic.questions) : null,
    topic.exercises ? t.count.exercises(topic.exercises) : null,
    !topic.terms && !topic.questions && topic.materials ? t.count.pdfs(topic.materials) : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/temas/${topic.id}`}
      className="group flex h-full flex-col gap-4 rounded-[24px] border border-line bg-surface p-6 transition-colors hover:border-line-strong hover:bg-raised"
    >
      <span className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-s-cover font-display text-lg italic text-s">
          {index ?? "·"}
        </span>
        <span className="min-w-0 flex-1 pt-1.5 font-display text-[21px] leading-snug tracking-tight">{topic.title}</span>
        <ChevronRightIcon className="mt-3 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
      </span>
      {topic.description && <span className="line-clamp-3 text-[14px] leading-relaxed text-fg-soft">{topic.description}</span>}
      {refs.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {refs.slice(0, 3).map((r, i) => (
            <SourceChip key={i} sourceRef={r} sources={sources} t={t} />
          ))}
        </span>
      )}
      <span className="mt-auto flex items-center gap-3 border-t border-line pt-3.5 text-[13px] text-muted">
        <span className="min-w-0 flex-1 truncate">{counts.join(" · ") || t.modules.noSummaryYet}</span>
        {progress !== null && (
          <>
            <span className="h-[5px] w-20 shrink-0 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className="block h-full rounded-full bg-s" style={{ width: `${progress}%` }} />
            </span>
            <span className="w-16 shrink-0 text-right" title={t.modules.progressTitle}>
              {t.modules.progress(topic.exercisesDone, topic.exercises)}
            </span>
          </>
        )}
      </span>
    </Link>
  );
}
