import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DetailSkeleton } from "@/components/detail-skeleton";
import { EditableHeader } from "@/components/editable-header";
import { DatesView } from "@/components/subject/dates-view";
import { ExercisesView } from "@/components/subject/exercises-view";
import { ModulesView } from "@/components/subject/modules-view";
import { OrganizeStatus } from "@/components/subject/organize-status";
import { SourcesPanel } from "@/components/subject/sources-panel";
import { SubjectTabs } from "@/components/subject/subject-tabs";
import type { PlanOutput, SourceRow, SubjectItem, TopicRow } from "@/components/subject/types";
import { ButtonLink } from "@/components/ui/button";
import { ChatIcon, PlusIcon } from "@/components/ui/icons";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { daysUntil, isModuleContent, SUBJECT_VIEWS, type SubjectView } from "@/lib/study";
import { subjectColor } from "@/lib/subject-color";
import { summaryMode } from "@/lib/summaries";
import { deleteSubject, renameSubject } from "@/app/materias/actions";

const MAIN = "flex w-full flex-1 flex-col gap-8 px-5 py-8 sm:px-10 lg:px-14 lg:py-10";

export default function SubjectPage({ params, searchParams }: PageProps<"/[lang]/materias/[subjectId]">) {
  return (
    <main className={MAIN}>
      <Suspense fallback={<DetailSkeleton />}>
        <Subject params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Subject({ params, searchParams }: Pick<PageProps<"/[lang]/materias/[subjectId]">, "params" | "searchParams">) {
  const [{ subjectId }, query] = await Promise.all([params, searchParams]);
  const [{ supabase, user }, t] = await Promise.all([requireUser(), getT()]);
  const w = t.workspace;

  // En paralelo: cada consulta es un viaje a Supabase.
  const [{ data: subject }, { data: topics }, { data: materials }, { data: items }, { data: summaries }, { data: plan }] =
    await Promise.all([
      supabase.from("subjects").select("id, name, color").eq("id", subjectId).maybeSingle(),
      supabase
        .from("topics")
        .select("id, title, description, origin, position, refs, created_at, materials(count)")
        .eq("subject_id", subjectId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("materials")
        .select("id, topic_id, kind, title, storage_path, external_url, status, error, page_count, size_bytes, created_at")
        .eq("subject_id", subjectId)
        .order("created_at", { ascending: true }),
      supabase
        .from("subject_items")
        .select("id, topic_id, kind, title, body, url, due_on, difficulty, refs, position, origin, done_at")
        .eq("subject_id", subjectId)
        .order("position", { ascending: true }),
      supabase
        .from("ai_outputs")
        .select("topic_id, content")
        .eq("subject_id", subjectId)
        .eq("owner_id", user.id)
        .eq("kind", "summary")
        .eq("status", "ready")
        .not("topic_id", "is", null),
      supabase
        .from("ai_outputs")
        .select("id, status, content, error, created_at, updated_at")
        .eq("subject_id", subjectId)
        .eq("owner_id", user.id)
        .eq("kind", "study_plan")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  if (!subject) notFound();

  const color = subjectColor(subject.id, subject.color);
  const sources = (materials ?? []) as SourceRow[];
  const allItems = (items ?? []) as SubjectItem[];
  const moduleStats = new Map(
    (summaries ?? []).flatMap((s) =>
      isModuleContent(s.content) && s.topic_id
        ? [[s.topic_id, { terms: s.content.module.glosario.length, questions: s.content.module.preguntas.length }] as const]
        : [],
    ),
  );
  // Los módulos armados por la IA van primero; después los temas creados a mano.
  const topicRows: TopicRow[] = [...(topics ?? [])]
    .sort((a, b) => Number(a.origin !== "ai") - Number(b.origin !== "ai"))
    .map((tp) => ({
      id: tp.id,
      title: tp.title,
      description: tp.description,
      origin: tp.origin as "ai" | "user",
      refs: tp.refs,
      materials: tp.materials[0]?.count ?? 0,
      terms: moduleStats.get(tp.id)?.terms ?? 0,
      questions: moduleStats.get(tp.id)?.questions ?? 0,
      exercises: allItems.filter((i) => i.kind === "exercise" && i.topic_id === tp.id).length,
      exercisesDone: allItems.filter((i) => i.kind === "exercise" && i.topic_id === tp.id && i.done_at).length,
    }));

  const planOutput = (plan ?? null) as PlanOutput | null;
  let queue = null;
  if (planOutput && (planOutput.status === "pending" || planOutput.status === "processing")) {
    const { data } = await supabase.rpc("summary_queue_info", { p_outputs: [planOutput.id] });
    queue = data?.[0] ?? null;
  }

  const breadcrumbs = <Breadcrumbs items={[{ href: "/materias", label: t.nav.subjects }]} />;
  const fileSources = sources.filter((s) => s.storage_path);

  // Materia nueva: primero se suman las fuentes.
  if (sources.length === 0 && topicRows.length === 0) {
    return (
      <div data-subject={color} className="mx-auto flex w-full max-w-[1040px] flex-col gap-8">
        {breadcrumbs}
        <SourcesPanel
          variant="onboarding"
          subjectId={subject.id}
          subjectName={subject.name}
          userId={user.id}
          initial={sources}
          plan={planOutput}
          refs={[]}
        />
      </div>
    );
  }

  const requested = typeof query.vista === "string" ? query.vista : "";
  const hasPlan = topicRows.length > 0 || allItems.length > 0;
  const view: SubjectView = (SUBJECT_VIEWS as readonly string[]).includes(requested)
    ? (requested as SubjectView)
    : hasPlan
      ? "modulos"
      : "fuentes";

  const exercises = allItems.filter((i) => i.kind === "exercise");
  const upcoming = allItems
    .filter((i) => i.kind === "date" && i.due_on && daysUntil(i.due_on) >= 0)
    .sort((a, b) => a.due_on!.localeCompare(b.due_on!));
  const nextDate = upcoming[0];
  const datesAndLinks = allItems.filter((i) => i.kind === "date" || i.kind === "link").length;
  const linkSources = sources.filter((s) => s.external_url);
  const refsByMaterial = [...topicRows.flatMap((tp) => (Array.isArray(tp.refs) ? tp.refs : [])), ...allItems.flatMap((i) => (Array.isArray(i.refs) ? i.refs : []))];

  const stats = [
    t.count.modules(topicRows.length),
    t.count.exercises(exercises.length),
    nextDate ? w.nextDate(nextDate.title, daysUntil(nextDate.due_on!)) : t.count.sources(sources.length),
  ];

  return (
    <div data-subject={color} className="flex flex-col gap-7">
      <header className="relative overflow-hidden rounded-[28px] bg-s-cover px-7 pb-8 pt-7 sm:px-10 sm:pb-9">
        <span aria-hidden="true" className="absolute -right-16 -top-24 size-72 rounded-full border border-s opacity-25" />
        <span aria-hidden="true" className="absolute -bottom-24 right-40 size-48 rounded-full border border-s opacity-20" />
        <div className="relative flex flex-col gap-5">
          {breadcrumbs}
          <EditableHeader
            id={subject.id}
            field="name"
            value={subject.name}
            labels={{ rename: t.subject.rename, renameTitle: t.subject.renameTitle, delete: t.subject.delete }}
            rename={renameSubject}
            remove={deleteSubject}
            deleteWarning={t.subject.deleteWarning(topicRows.length, sources.length)}
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-fg-soft">{stats.join(" · ")}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {sources.length > 0 && (
                <ButtonLink href={`/consultas/nueva?materia=${subject.id}`} icon={<ChatIcon size={16} />}>
                  {t.consultas.askKora}
                </ButtonLink>
              )}
              <ButtonLink href={`/materias/${subject.id}?vista=fuentes`} variant="primary" icon={<PlusIcon size={16} />}>
                {w.addSources}
              </ButtonLink>
            </div>
          </div>
        </div>
      </header>

      <SubjectTabs
        subjectId={subject.id}
        active={view}
        counts={{ modulos: topicRows.length, ejercicios: exercises.length, fechas: datesAndLinks + linkSources.length, fuentes: sources.length }}
      />

      <OrganizeStatus
        key={planOutput ? `${planOutput.id}-${planOutput.status}-${planOutput.updated_at}` : "none"}
        subjectId={subject.id}
        userId={user.id}
        plan={planOutput}
        queue={queue}
        mode={summaryMode()}
        sourceTitles={Object.fromEntries(sources.map((s) => [s.id, s.title]))}
        hasFiles={fileSources.length > 0}
        newSince={
          planOutput?.status === "ready"
            ? fileSources.filter((s) => s.created_at > planOutput.created_at).length
            : 0
        }
        compact={view !== "fuentes"}
      />

      {view === "modulos" && (
        <ModulesView
          subjectId={subject.id}
          subjectName={subject.name}
          topics={topicRows}
          sources={sources}
          upcoming={upcoming.slice(0, 2)}
          planReady={planOutput?.status === "ready"}
        />
      )}
      {view === "ejercicios" && <ExercisesView items={exercises} topics={topicRows} sources={sources} />}
      {view === "fechas" && <DatesView items={allItems} sources={sources} />}
      {view === "fuentes" && (
        <SourcesPanel
          variant="manage"
          subjectId={subject.id}
          subjectName={subject.name}
          userId={user.id}
          initial={sources}
          plan={planOutput}
          refs={refsByMaterial}
        />
      )}
    </div>
  );
}
