import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { TopicMaterials, type MaterialWithSummary } from "./topic-materials";

export default function TopicPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando el tema…</p>}>
        <Topic params={params} />
      </Suspense>
    </main>
  );
}

async function Topic({ params }: { params: Promise<{ topicId: string }> }) {
  const { topicId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/ingresar");

  const { data: topic } = await supabase
    .from("topics")
    .select("id, title, subject_id, subjects(name)")
    .eq("id", topicId)
    .maybeSingle();
  if (!topic) notFound();

  const { data: materials } = await supabase
    .from("materials")
    .select(
      "id, title, kind, status, error, page_count, created_at, ai_outputs(id, kind, status, content, error, owner_id, cost_usd, created_at)",
    )
    .eq("topic_id", topicId)
    .order("created_at", { ascending: false });

  const initial: MaterialWithSummary[] = (materials ?? []).map((m) => ({
    ...m,
    summary:
      m.ai_outputs
        .filter((o) => o.kind === "summary" && o.owner_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
  }));

  return (
    <>
      <header className="flex flex-col gap-1">
        <Link href={`/materias/${topic.subject_id}`} className="text-sm text-zinc-500 hover:underline">
          ← {topic.subjects?.name}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{topic.title}</h1>
      </header>
      <TopicMaterials
        topicId={topic.id}
        subjectId={topic.subject_id}
        userId={user.id}
        initial={initial}
      />
    </>
  );
}
