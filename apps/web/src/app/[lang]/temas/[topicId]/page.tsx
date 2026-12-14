import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DetailSkeleton } from "@/components/detail-skeleton";
import { EditableHeader } from "@/components/editable-header";
import { ChatIcon } from "@/components/ui/icons";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { summaryMode } from "@/lib/summaries";
import { deleteTopic, renameTopic } from "@/app/materias/actions";
import { TopicMaterials, type MaterialWithSummary, type QueueInfo } from "./topic-materials";

export default function TopicPage({ params, searchParams }: PageProps<"/[lang]/temas/[topicId]">) {
  return (
    <main className="flex w-full flex-1 flex-col gap-8 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <Suspense fallback={<DetailSkeleton />}>
        <Topic params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Topic({ params, searchParams }: Pick<PageProps<"/[lang]/temas/[topicId]">, "params" | "searchParams">) {
  const [{ topicId }, query] = await Promise.all([params, searchParams]);
  const initialPdf = typeof query.pdf === "string" ? query.pdf : undefined;
  const initialView = query.vista === "preguntas" || query.vista === "glosario" ? query.vista : "resumen";
  const [{ supabase, user }, t] = await Promise.all([requireUser(), getT()]);

  // En paralelo: cada consulta es un viaje a Supabase.
  const [{ data: topic }, { data: materials }] = await Promise.all([
    supabase.from("topics").select("id, title, subject_id, subjects(id, name, color)").eq("id", topicId).maybeSingle(),
    supabase
      .from("materials")
      .select(
        "id, title, kind, status, error, page_count, size_bytes, storage_path, created_at, ai_outputs(id, kind, status, content, error, owner_id, cost_usd, created_at, updated_at)",
      )
      .eq("topic_id", topicId)
      .order("created_at", { ascending: false }),
  ]);
  if (!topic) notFound();

  const initial: MaterialWithSummary[] = (materials ?? []).map(({ ai_outputs, ...m }) => ({
    ...m,
    summary:
      ai_outputs
        .filter((o) => o.kind === "summary" && o.owner_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
  }));

  const waiting = initial.flatMap((m) =>
    m.summary && (m.summary.status === "pending" || m.summary.status === "processing") ? [m.summary.id] : [],
  );
  let queue: QueueInfo[] = [];
  if (waiting.length) {
    const { data } = await supabase.rpc("summary_queue_info", { p_outputs: waiting });
    queue = data ?? [];
  }

  return (
    <>
      <header data-subject={subjectColor(topic.subject_id, topic.subjects?.color)} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span aria-hidden="true" className="size-3 shrink-0 rounded-[5px] bg-s" />
          <Breadcrumbs
            items={[
              { href: "/materias", label: t.nav.subjects },
              { href: `/materias/${topic.subject_id}`, label: topic.subjects?.name ?? t.subject.fallbackName },
            ]}
          />
          {initial.length > 0 && (
            <Link
              href={`/consultas/nueva?materia=${topic.subject_id}&tema=${topic.id}`}
              className="ml-auto inline-flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-medium text-fg transition-colors hover:bg-hover"
            >
              <ChatIcon size={15} />
              {t.consultas.askTopic}
            </Link>
          )}
        </div>
        <EditableHeader
          id={topic.id}
          field="title"
          value={topic.title}
          labels={{ rename: t.topic.rename, renameTitle: t.topic.renameTitle, delete: t.topic.delete }}
          rename={renameTopic}
          remove={deleteTopic}
          deleteWarning={t.topic.deleteWarning(initial.length)}
        />
      </header>
      <TopicMaterials
        topicId={topic.id}
        subjectId={topic.subject_id}
        userId={user.id}
        initial={initial}
        initialQueue={queue}
        mode={summaryMode()}
        initialPdf={initialPdf}
        initialView={initialView}
      />
    </>
  );
}
