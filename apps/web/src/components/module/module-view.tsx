"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { NotesIllustration } from "@/components/illustrations";
import { ExercisesView } from "@/components/subject/exercises-view";
import { shortTitle } from "@/components/subject/source-chip";
import type { SubjectItem } from "@/components/subject/types";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { EmptyState, Spinner } from "@/components/ui/feedback";
import { ExternalIcon, FileIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";
import { MODULE_TABS, refRange, type ModuleTab, type SourceRef } from "@/lib/study";
import { createClient } from "@/lib/supabase/client";

/** Contenido de estudio de un módulo, venga del plan de la materia o del resumen de un PDF. */
export interface StudyContent {
  key: string;
  /** Para elegir entre varios PDFs de un tema viejo; vacío en módulos. */
  label: string;
  title?: string;
  idea: string;
  points: string[];
  sections: { title: string; body: string; ref: SourceRef | null; label: string }[];
  glossary: { term: string; definition: string }[];
  questions: { question: string; answer: string }[];
}

export interface ModuleSource {
  id: string;
  title: string;
  kind: string;
  storagePath: string | null;
  url: string | null;
  pageCount: number | null;
  from: number;
  to: number;
}

/** Un módulo a ancho completo: Resumen, Glosario, Preguntas, Ejercicios y Fuentes (con el PDF adentro). */
export function ModuleView({
  topicId,
  subjectId,
  initialTab,
  contents,
  exercises,
  sources,
  allSources,
}: {
  topicId: string;
  subjectId: string;
  initialTab: ModuleTab;
  contents: StudyContent[];
  exercises: SubjectItem[];
  sources: ModuleSource[];
  allSources: { id: string; title: string }[];
}) {
  const dict = useT();
  const t = dict.module;
  const id = useId();
  const [tab, setTab] = useState<ModuleTab>(initialTab);
  const [contentKey, setContentKey] = useState(contents[0]?.key);
  const [open, setOpen] = useState<{ sourceId: string; page: number } | null>(() =>
    sources[0] ? { sourceId: sources[0].id, page: sources[0].from || 1 } : null,
  );
  const content = contents.find((c) => c.key === contentKey) ?? contents[0];

  const counts: Record<ModuleTab, number | undefined> = {
    resumen: undefined,
    glosario: content?.glossary.length,
    preguntas: content?.questions.length,
    ejercicios: exercises.length,
    fuentes: sources.length,
  };

  function go(next: ModuleTab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "resumen") url.searchParams.delete("vista");
    else url.searchParams.set("vista", next);
    window.history.replaceState(null, "", url);
  }

  function openPage(ref: SourceRef) {
    setOpen({ sourceId: ref.material_id, page: ref.from || 1 });
    go("fuentes");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex flex-col gap-7">
      <div
        role="tablist"
        aria-label={t.tabsLabel}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-subtle p-1"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const i = MODULE_TABS.indexOf(tab);
          const next = MODULE_TABS[(i + (e.key === "ArrowRight" ? 1 : MODULE_TABS.length - 1)) % MODULE_TABS.length]!;
          go(next);
          document.getElementById(`${id}-${next}`)?.focus();
        }}
      >
        {MODULE_TABS.map((key) => (
          <button
            key={key}
            id={`${id}-${key}`}
            role="tab"
            type="button"
            aria-selected={tab === key}
            aria-controls={`${id}-panel`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => go(key)}
            className={`h-10 shrink-0 rounded-full px-[18px] text-sm font-medium transition-colors ${
              tab === key ? "bg-accent text-accent-fg" : "text-muted hover:bg-hover hover:text-fg"
            }`}
          >
            {t.tabs[key]}
            {counts[key] ? <span className={`ml-1.5 ${tab === key ? "opacity-70" : "text-faint"}`}>· {counts[key]}</span> : null}
          </button>
        ))}
      </div>

      {contents.length > 1 && tab !== "fuentes" && tab !== "ejercicios" && (
        <div role="group" aria-label={t.pickPdf} className="flex flex-wrap gap-1.5">
          {contents.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.key === content?.key}
              onClick={() => setContentKey(c.key)}
              className={`flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] transition-colors ${
                c.key === content?.key ? "bg-fg font-semibold text-bg" : "border border-line-strong text-fg-soft hover:bg-hover"
              }`}
            >
              <FileIcon size={15} />
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}>
        {(tab === "resumen" || tab === "glosario" || tab === "preguntas") && !content && (
          <EmptyState
            illustration={<NotesIllustration />}
            title={t.emptyTitle}
            action={
              <ButtonLink href={`/materias/${subjectId}?vista=fuentes`} variant="primary">
                {t.emptyAction}
              </ButtonLink>
            }
          >
            {t.emptyBody}
          </EmptyState>
        )}

        {tab === "resumen" && content && <SummaryTab content={content} onOpenPage={openPage} sources={allSources} />}

        {tab === "glosario" && content && (
          <dl className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {content.glossary.map((g, i) => (
              <div key={i} className="flex flex-col gap-1.5 rounded-[22px] border border-line bg-surface px-5 py-[18px]">
                <dt className="font-display text-[19px] text-s">{g.term}</dt>
                <dd className="text-[14px] leading-relaxed text-fg-soft">{g.definition}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === "preguntas" && content && <QuestionsTab questions={content.questions} />}

        {tab === "ejercicios" && (
          <ExercisesView items={exercises} topics={[{ id: topicId, title: "", origin: "ai" }]} sources={allSources} single />
        )}

        {tab === "fuentes" && <SourcesTab sources={sources} open={open} onOpen={setOpen} subjectId={subjectId} />}
      </div>
    </div>
  );
}

function SummaryTab({
  content,
  onOpenPage,
  sources,
}: {
  content: StudyContent;
  onOpenPage: (ref: SourceRef) => void;
  sources: { id: string; title: string }[];
}) {
  const dict = useT();
  const t = dict.module;
  return (
    <article className="flex flex-col gap-9 text-[15px] leading-relaxed">
      {content.title && <h2 className="font-display text-[30px] font-normal leading-tight tracking-tight">{content.title}</h2>}
      {content.idea && (
        <div className="flex flex-col gap-2.5 rounded-[24px] bg-quote px-7 py-6">
          <p className="text-xs font-semibold tracking-wide text-accent-text">{dict.summary.centralIdea}</p>
          <p className="max-w-[920px] font-display text-[20px] leading-normal">{content.idea}</p>
        </div>
      )}

      {content.points.length > 0 && (
        <section className="flex flex-col gap-4">
          <h3 className="font-display text-[24px]">{dict.summary.keyPoints}</h3>
          <ol className="grid gap-x-10 gap-y-3.5 lg:grid-cols-2">
            {content.points.map((p, i) => (
              <li key={i} className="flex gap-4">
                <span className="w-6 shrink-0 text-right font-display text-lg italic leading-normal text-accent-text">{i + 1}</span>
                <span className="text-fg-soft">{p}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {content.sections.length > 0 && (
        <section className="flex flex-col">
          <h3 className="mb-2 font-display text-[24px]">{t.bySection}</h3>
          {content.sections.map((sec, i) => {
            const source = sec.ref && sources.find((s) => s.id === sec.ref!.material_id);
            const label = sec.label ? dict.study.pages(sec.label) : "";
            return (
              <section key={i} className="flex flex-col gap-2.5 border-t border-line py-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h4 className="font-display text-[21px] leading-snug">{sec.title}</h4>
                  {sec.ref && source && (
                    <button
                      type="button"
                      onClick={() => onOpenPage(sec.ref!)}
                      title={t.openAtPage}
                      className="h-7 shrink-0 rounded-full bg-hover px-3 text-[12.5px] text-muted transition-colors hover:text-fg"
                    >
                      {[label, sources.length > 1 ? shortTitle(source.title, 20) : ""].filter(Boolean).join(" · ") || shortTitle(source.title)}
                    </button>
                  )}
                </div>
                <p className="max-w-[880px] whitespace-pre-line text-fg-soft">{sec.body}</p>
              </section>
            );
          })}
        </section>
      )}
    </article>
  );
}

function QuestionsTab({ questions }: { questions: StudyContent["questions"] }) {
  const t = useT().module;
  return (
    <ol className="flex flex-col gap-2.5">
      {questions.map((q, i) =>
        q.answer ? (
          <li key={i}>
            <details className="group rounded-[22px] border border-line bg-surface px-5 py-4">
              <summary className="flex cursor-pointer list-none items-start gap-4 [&::-webkit-details-marker]:hidden">
                <span className="w-6 shrink-0 font-display text-lg italic text-accent-text">{i + 1}</span>
                <span className="flex-1 pt-0.5">{q.question}</span>
                <span className="shrink-0 pt-1 text-[13px] text-muted group-open:hidden">{t.showAnswer}</span>
                <span className="hidden shrink-0 pt-1 text-[13px] text-muted group-open:inline">{t.hideAnswer}</span>
              </summary>
              <p className="ml-10 mt-3 text-[14.5px] leading-relaxed text-fg-soft">{q.answer}</p>
            </details>
          </li>
        ) : (
          <li key={i} className="flex items-start gap-4 rounded-[22px] border border-line bg-surface px-5 py-4">
            <span className="w-6 shrink-0 font-display text-lg italic text-accent-text">{i + 1}</span>
            <span className="pt-0.5">{q.question}</span>
          </li>
        ),
      )}
    </ol>
  );
}

function SourcesTab({
  sources,
  open,
  onOpen,
  subjectId,
}: {
  sources: ModuleSource[];
  open: { sourceId: string; page: number } | null;
  onOpen: (o: { sourceId: string; page: number }) => void;
  subjectId: string;
}) {
  const dict = useT();
  const t = dict.module;
  const supabase = useMemo(() => createClient(), []);
  const current = sources.find((s) => s.id === open?.sourceId) ?? sources[0];
  const [signed, setSigned] = useState<{ id: string; url: string } | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  useEffect(() => {
    if (!current?.storagePath || signed?.id === current.id) return;
    let cancelled = false;
    supabase.storage
      .from("materials")
      .createSignedUrl(current.storagePath, 60 * 60)
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.signedUrl) setSigned({ id: current.id, url: data.signedUrl });
        else setFailedId(current.id);
      });
    return () => {
      cancelled = true;
    };
  }, [current, signed?.id, supabase]);

  if (!current) {
    return (
      <EmptyState illustration={<NotesIllustration />} title={t.noSourcesTitle}>
        {t.noSourcesBody}{" "}
        <Link href={`/materias/${subjectId}?vista=fuentes`} className="text-accent-text hover:underline">
          {t.noSourcesLink}
        </Link>
      </EmptyState>
    );
  }

  const page = current.id === open?.sourceId ? open.page : current.from || 1;
  const url = signed?.id === current.id ? signed.url : null;
  const isPdf = current.kind === "pdf";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {sources.map((s) => {
          const on = s.id === current.id;
          const range = refRange(s);
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => onOpen({ sourceId: s.id, page: s.from || 1 })}
              className={`h-10 rounded-full px-4 text-[13.5px] transition-colors ${
                on ? "bg-fg font-semibold text-bg" : "border border-line-strong text-fg-soft hover:bg-hover"
              }`}
            >
              {shortTitle(s.title)}
              {range ? ` · ${dict.study.pages(range)}` : ""}
            </button>
          );
        })}
        <span className="flex-1" />
        {isPdf && current.pageCount ? (
          <span className="text-[13.5px] text-muted">{t.pageOf(page, current.pageCount)}</span>
        ) : null}
        {(url || current.url) && (
          <a
            href={current.url ?? `${url}#page=${page}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            <ExternalIcon size={15} />
            {current.url ? t.openLink : t.openFull}
          </a>
        )}
      </div>

      {isPdf ? (
        <div className="overflow-hidden rounded-[24px] border border-line bg-subtle">
          {url ? (
            <iframe
              key={`${current.id}-${page}`}
              src={`${url}#page=${page}&view=FitH`}
              title={current.title}
              className="h-[78vh] min-h-[560px] w-full border-0 bg-subtle"
            />
          ) : (
            <div className="flex h-[60vh] items-center justify-center gap-3 text-sm text-muted">
              {failedId === current.id ? t.viewerFailed : <Spinner className="size-5" />}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4 rounded-[24px] border border-line bg-surface px-6 py-5">
          <span className="flex size-11 items-center justify-center rounded-[14px] bg-s-cover text-s">
            <FileIcon size={20} />
          </span>
          <span className="flex min-w-[220px] flex-1 flex-col">
            <span className="font-medium">{current.title}</span>
            <span className="text-[13px] text-muted">{current.url ? t.linkHint : t.docxHint}</span>
          </span>
          {url && !current.url && (
            <a href={url} className={buttonStyles({ variant: "secondary", size: "sm" })}>
              {t.download}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
