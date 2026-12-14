import Link from "next/link";
import { Suspense } from "react";
import { Greeting } from "@/components/greeting";
import { GuestHeader } from "@/components/guest-header";
import { HeroArt } from "@/components/hero-art";
import { ShelfIllustration, UploadIllustration } from "@/components/illustrations";
import { NewSubjectButton, NewSubjectTile } from "@/components/new-subject";
import { SubjectCard } from "@/components/subject-card";
import type { SummaryContent } from "@/components/summary-view";
import { isModuleContent } from "@/lib/study";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { ArrowRightIcon, CheckIcon, ChatIcon, FolderIcon, SparkIcon } from "@/components/ui/icons";
import { WelcomeTour } from "@/components/welcome-tour";
import type { Dictionary } from "@/i18n/dictionaries";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";

export default function Home() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

const MAIN = "flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10";

async function HomeContent() {
  const [{ user, supabase }, t] = await Promise.all([getSessionUser(), getT()]);
  if (!user) return <Landing t={t} />;

  const [{ data: subjects }, { data: latest }, { count: readyCount }, { count: materialCount }] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, color, topics(count), materials(count)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("ai_outputs")
      .select("id, content, material_id, topic_id, materials(title, topic_id), topics(title), subjects(id, name, color)")
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ai_outputs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready"),
    supabase.from("materials").select("id", { count: "exact", head: true }).eq("uploaded_by", user.id),
  ]);

  const list = subjects ?? [];
  const firstName = user.name?.split(/\s+/)[0];
  const done = [list.length > 0, (materialCount ?? 0) > 0, (readyCount ?? 0) > 0];
  const steps = t.home.steps.map((s, i) => ({ ...s, done: done[i] }));
  const doneCount = steps.filter((s) => s.done).length;
  const raw = latest?.content;
  const legacy = (raw as SummaryContent | undefined)?.summary;
  const continueWith = !latest
    ? null
    : isModuleContent(raw)
      ? { title: latest.topics?.title ?? t.home.lastSummary, idea: raw.module.idea_central, questions: raw.module.preguntas.length }
      : legacy
        ? {
            title: legacy.titulo || latest.materials?.title || t.home.lastSummary,
            idea: legacy.idea_central,
            questions: legacy.preguntas_repaso.length,
          }
        : null;

  return (
    <main className={MAIN}>
      <WelcomeTour userId={user.id} firstName={firstName} />

      <header className="flex flex-wrap items-end justify-between gap-5">
        <Greeting firstName={firstName} />
        <NewSubjectButton />
      </header>

      <div className={`grid gap-6 ${doneCount < steps.length ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        {latest && continueWith ? (
          <ContinueCard
            topicId={latest.topic_id ?? latest.materials?.topic_id ?? null}
            title={continueWith.title}
            idea={continueWith.idea}
            questions={continueWith.questions}
            subject={latest.subjects}
            topicTitle={isModuleContent(raw) ? undefined : latest.topics?.title}
            t={t}
          />
        ) : (
          <section className="flex flex-col items-center gap-6 rounded-[28px] border border-line bg-surface p-8 sm:flex-row sm:p-10">
            <div className="shrink-0">
              <UploadIllustration />
            </div>
            <div className="flex flex-col gap-3 text-center sm:text-left">
              <p className="text-[13px] font-semibold text-accent-text">{t.home.firstSummaryEyebrow}</p>
              <h2 className="font-display text-[28px] leading-tight tracking-tight">
                {t.home.firstSummaryTitle}
              </h2>
              <p className="max-w-lg text-[15px] text-muted">
                {t.home.firstSummaryBody}
              </p>
            </div>
          </section>
        )}

        {doneCount < steps.length && <GettingStarted steps={steps} doneCount={doneCount} t={t} />}
      </div>

      <section aria-labelledby="tus-materias" className="flex flex-col gap-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="tus-materias" className="font-display text-[28px] tracking-tight">
            {t.home.yourSubjects}
          </h2>
          {list.length > 0 && (
            <Link href="/materias" className="text-sm font-medium text-muted transition-colors hover:text-fg">
              {t.home.seeAll}
            </Link>
          )}
        </div>
        {list.length === 0 ? (
          <EmptyState
            illustration={<ShelfIllustration />}
            title={t.subjects.emptyTitle}
            action={<NewSubjectButton label={t.newSubject.createFirst} />}
          >
            {t.home.emptyBody}
          </EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {list.slice(0, 7).map((s) => (
              <li key={s.id}>
                <SubjectCard
                  id={s.id}
                  name={s.name}
                  color={subjectColor(s.id, s.color)}
                  topics={s.topics[0]?.count ?? 0}
                  materials={s.materials[0]?.count ?? 0}
                />
              </li>
            ))}
            <li>
              <NewSubjectTile />
            </li>
          </ul>
        )}
      </section>
    </main>
  );
}

function ContinueCard({
  topicId,
  title,
  idea,
  questions,
  subject,
  topicTitle,
  t,
}: {
  topicId: string | null;
  title: string;
  idea: string;
  questions: number;
  subject: { id: string; name: string; color: string | null } | null;
  topicTitle?: string;
  t: Dictionary;
}) {
  const color = subject ? subjectColor(subject.id, subject.color) : "celeste";
  const href = topicId ? `/temas/${topicId}` : subject ? `/materias/${subject.id}` : "/materias";
  return (
    <section
      data-subject={color}
      aria-labelledby="seguir-estudiando"
      className="relative flex flex-col gap-5 overflow-hidden rounded-[28px] border border-line bg-surface p-7 sm:p-9"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-s" />
      <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <span className="font-semibold text-accent-text">{t.home.keepStudying}</span>
        {subject && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-[4px] bg-s" />
              {subject.name}
            </span>
          </>
        )}
        {topicTitle && (
          <>
            <span aria-hidden="true">·</span>
            <span>{topicTitle}</span>
          </>
        )}
      </p>
      <h2 id="seguir-estudiando" className="font-display text-[30px] leading-[1.15] tracking-tight">
        {title}
      </h2>
      {idea && (
        <blockquote className="rounded-[20px] border-l-[3px] border-accent bg-quote px-6 py-5">
          <p className="mb-1.5 text-xs font-semibold text-accent-text">{t.summary.centralIdea}</p>
          <p className="font-display text-lg leading-snug">{idea}</p>
        </blockquote>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={href} variant="primary">
          {t.home.keepReading}
        </ButtonLink>
        {questions > 0 && topicId && (
          <ButtonLink
            href={`/temas/${topicId}?vista=preguntas`}
            variant="secondary"
          >
            {t.home.reviewQuestions(questions)}
          </ButtonLink>
        )}
      </div>
    </section>
  );
}

function GettingStarted({
  steps,
  doneCount,
  t,
}: {
  steps: { label: string; hint: string; done: boolean }[];
  doneCount: number;
  t: Dictionary;
}) {
  const pct = Math.round((doneCount / steps.length) * 100);
  const next = steps.findIndex((s) => !s.done);
  return (
    <aside
      data-tour="getting-started"
      aria-labelledby="primeros-pasos"
      className="flex flex-col gap-5 rounded-[28px] border border-line bg-surface p-7"
    >
      <div className="flex items-center gap-4">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneCount}
          aria-label={t.home.progressLabel}
          className="relative grid size-14 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--accent) ${pct}%, var(--hover) 0)` }}
        >
          <span className="grid size-11 place-items-center rounded-full bg-surface text-[13px] font-semibold">
            {doneCount}/{steps.length}
          </span>
        </div>
        <div className="flex flex-col">
          <h2 id="primeros-pasos" className="font-display text-[22px] leading-tight">
            {t.home.gettingStarted}
          </h2>
          <p className="text-[13px] text-muted">{t.home.gettingStartedHint}</p>
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {steps.map((s, i) => (
          <li
            key={s.label}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${i === next ? "bg-hover" : ""}`}
          >
            {s.done ? (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                <CheckIcon size={13} />
              </span>
            ) : (
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-semibold ${
                  i === next ? "border-accent text-accent-text" : "border-line-strong text-faint"
                }`}
              >
                {i + 1}
              </span>
            )}
            <span className="flex min-w-0 flex-col">
              <span className={`text-sm font-medium ${s.done ? "text-faint line-through" : ""}`}>
                <span className="sr-only">{s.done ? t.home.done : t.home.pending}</span>
                {s.label}
              </span>
              {i === next && <span className="text-xs text-muted">{s.hint}</span>}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

const FEATURES = [
  { color: "celeste", icon: <SparkIcon size={22} /> },
  { color: "turquesa", icon: <FolderIcon size={22} /> },
  { color: "arena", icon: <ChatIcon size={22} /> },
] as const;

function Landing({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <div className="flex flex-1 flex-col">
      <GuestHeader t={t} />
      <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-20 px-5 pb-20 pt-10 sm:px-10 lg:pt-16">
        <section className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="flex flex-col gap-7">
            <p className="text-[13px] font-semibold text-accent-text">{l.eyebrow}</p>
            <h1 className="font-display text-[44px] font-normal leading-[1.04] tracking-tight sm:text-[64px]">
              {l.titleStart}
              <em className="text-accent-text">{l.titleEmphasis}</em>
              {l.titleEnd}
            </h1>
            <p className="max-w-xl text-lg text-muted">{l.body}</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/registro" variant="primary" icon={<ArrowRightIcon />} className="flex-row-reverse">
                {l.signupCta}
              </ButtonLink>
              <ButtonLink href="/ingresar" variant="secondary">
                {l.loginCta}
              </ButtonLink>
            </div>
          </div>
          <div className="hidden justify-center lg:flex">
            <HeroArt t={t} />
          </div>
        </section>

        <ul className="grid gap-5 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <li key={f.color} data-subject={f.color} className="flex flex-col gap-4 rounded-[28px] border border-line bg-surface p-7">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-s-cover text-s">{f.icon}</span>
              <h2 className="font-display text-[22px] leading-tight">{l.features[i].title}</h2>
              <p className="text-[15px] text-muted">{l.features[i].body}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <main className={MAIN} aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-80" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-[280px] rounded-[28px]" />
        <Skeleton className="h-[280px] rounded-[28px]" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-[248px] rounded-[24px]" />
        <Skeleton className="h-[248px] rounded-[24px]" />
        <Skeleton className="h-[248px] rounded-[24px]" />
      </div>
    </main>
  );
}
