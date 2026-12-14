import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatSkeleton } from "@/components/tutor/chat-skeleton";
import { TutorChat } from "@/components/tutor/tutor-chat";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { loadMessages, loadReadiness, loadSuggestions, loadTopics, tutorEnabled } from "@/lib/tutor-data";

export default function ConsultaPage({ params }: PageProps<"/[lang]/consultas/[conversationId]">) {
  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <Suspense fallback={<ChatSkeleton />}>
        <Consulta params={params} />
      </Suspense>
    </main>
  );
}

async function Consulta({ params }: Pick<PageProps<"/[lang]/consultas/[conversationId]">, "params">) {
  const { conversationId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) notFound();
  const [{ supabase }, t] = await Promise.all([requireUser(), getT()]);

  const { data: conv } = await supabase
    .from("conversations")
    .select("id, title, subject_id, subjects(id, name, color)")
    .eq("id", conversationId)
    .eq("kind", "ai_tutor")
    .maybeSingle();
  if (!conv?.subjects) notFound();
  const subject = conv.subjects;

  const [messages, topics, readiness] = await Promise.all([
    loadMessages(supabase, conv.id),
    loadTopics(supabase, subject.id),
    loadReadiness(supabase, subject.id),
  ]);
  // Sigue con el alcance de la última respuesta (toda la materia o un tema).
  const lastTopic = [...messages].reverse().find((m) => m.meta)?.meta?.topicId ?? null;
  const topicId = topics.some((t) => t.id === lastTopic) ? lastTopic : null;
  const suggestions = messages.length ? [] : await loadSuggestions(supabase, subject.id, topicId, t);

  return (
    <TutorChat
      key={conv.id}
      subject={{ id: subject.id, name: subject.name, color: subjectColor(subject.id, subject.color) }}
      topics={topics}
      initialTopicId={topicId}
      conversation={{ id: conv.id, title: conv.title ?? t.consultas.untitled }}
      initialMessages={messages}
      suggestions={suggestions}
      initialReadiness={readiness}
      enabled={tutorEnabled()}
    />
  );
}
