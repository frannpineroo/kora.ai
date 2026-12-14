import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ChatSkeleton } from "@/components/tutor/chat-skeleton";
import { TutorChat } from "@/components/tutor/tutor-chat";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { loadReadiness, loadSuggestions, loadTopics, tutorEnabled } from "@/lib/tutor-data";

export default function NewConsultaPage({ searchParams }: PageProps<"/[lang]/consultas/nueva">) {
  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <Suspense fallback={<ChatSkeleton />}>
        <NewConsulta searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NewConsulta({ searchParams }: Pick<PageProps<"/[lang]/consultas/nueva">, "searchParams">) {
  const query = await searchParams;
  const subjectId = typeof query.materia === "string" ? query.materia : null;
  if (!subjectId) redirect("/consultas");
  const topicParam = typeof query.tema === "string" ? query.tema : null;
  const [{ supabase }, t] = await Promise.all([requireUser(), getT()]);

  const [{ data: subject }, topics] = await Promise.all([
    supabase.from("subjects").select("id, name, color").eq("id", subjectId).maybeSingle(),
    loadTopics(supabase, subjectId),
  ]);
  if (!subject) notFound();
  const topicId = topics.some((t) => t.id === topicParam) ? topicParam : null;
  const [readiness, suggestions] = await Promise.all([
    loadReadiness(supabase, subject.id),
    loadSuggestions(supabase, subject.id, topicId, t),
  ]);

  return (
    <TutorChat
      key={`${subject.id}-${topicId ?? ""}`}
      subject={{ id: subject.id, name: subject.name, color: subjectColor(subject.id, subject.color) }}
      topics={topics}
      initialTopicId={topicId}
      conversation={null}
      initialMessages={[]}
      suggestions={suggestions}
      initialReadiness={readiness}
      enabled={tutorEnabled()}
    />
  );
}
