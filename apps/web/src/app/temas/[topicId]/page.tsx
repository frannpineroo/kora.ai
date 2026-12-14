import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableHeader } from "@/components/editable-header";
import { requireUser } from "@/lib/auth";
import { summaryMode } from "@/lib/summaries";
import { deleteTopic, renameTopic } from "../../materias/actions";
import { TopicMaterials, type MaterialWithSummary, type QueueInfo } from "./topic-materials";

export default function TopicPage({ params }: PageProps<"/temas/[topicId]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando el tema…</p>}>
        <Topic params={params} />
      </Suspense>
    </main>
  );
}

async function Topic({ params }: Pick<PageProps<"/temas/[topicId]">, "params">) {
  const { topicId } = await params;
  const { supabase, user } = await requireUser();

  // En paralelo: cada consulta es un viaje a Supabase.
  const [{ data: topic }, { data: materials }] = await Promise.all([
    supabase.from("topics").select("id, title, subject_id, subjects(name)").eq("id", topicId).maybeSingle(),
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
      <header className="flex flex-col gap-1">
        <Link href={`/materias/${topic.subject_id}`} className="text-sm text-zinc-500 hover:underline">
          ← {topic.subjects?.name}
        </Link>
        <EditableHeader
          id={topic.id}
          field="title"
          value={topic.title}
          rename={renameTopic}
          remove={deleteTopic}
          deleteWarning={`Se borran el tema, sus ${initial.length} materiales y sus resúmenes. No se puede deshacer.`}
        />
      </header>
      <TopicMaterials
        topicId={topic.id}
        subjectId={topic.subject_id}
        userId={user.id}
        initial={initial}
        initialQueue={queue}
        mode={summaryMode()}
      />
    </>
  );
}
