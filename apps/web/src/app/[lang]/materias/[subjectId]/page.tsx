import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CreateDialog } from "@/components/create-dialog";
import { DetailSkeleton } from "@/components/detail-skeleton";
import { EditableHeader } from "@/components/editable-header";
import { NotesIllustration } from "@/components/illustrations";
import { EmptyState } from "@/components/ui/feedback";
import { ChatIcon, ChevronRightIcon } from "@/components/ui/icons";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { createTopic, deleteSubject, renameSubject } from "@/app/materias/actions";

export default function SubjectPage({ params }: PageProps<"/[lang]/materias/[subjectId]">) {
  return (
    <main className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <Suspense fallback={<DetailSkeleton />}>
        <Subject params={params} />
      </Suspense>
    </main>
  );
}

async function Subject({ params }: Pick<PageProps<"/[lang]/materias/[subjectId]">, "params">) {
  const { subjectId } = await params;
  const [{ supabase }, t] = await Promise.all([requireUser(), getT()]);
  const s = t.subject;

  const { data: subject } = await supabase
    .from("subjects")
    .select("id, name, color, topics(id, title, created_at, materials(count))")
    .eq("id", subjectId)
    .order("created_at", { referencedTable: "topics", ascending: true })
    .maybeSingle();
  if (!subject) notFound();

  const color = subjectColor(subject.id, subject.color);
  const pdfTotal = subject.topics.reduce((n, t) => n + (t.materials[0]?.count ?? 0), 0);
  const topicDialog = (label: string, variant?: "primary" | "secondary") => (
    <CreateDialog
      action={createTopic}
      name="title"
      label={s.topicLabel}
      placeholder={s.topicPlaceholder}
      title={s.newTopic}
      description={s.topicDescription(subject.name)}
      triggerLabel={label}
      submitLabel={s.createTopic}
      variant={variant}
      hidden={{ subject_id: subject.id }}
    />
  );

  return (
    <div data-subject={color} className="flex flex-col gap-10">
      <header className="relative overflow-hidden rounded-[28px] bg-s-cover px-7 pb-8 pt-7 sm:px-10 sm:pb-10">
        <span aria-hidden="true" className="absolute -right-16 -top-24 size-72 rounded-full border border-s opacity-25" />
        <span aria-hidden="true" className="absolute -bottom-24 right-40 size-48 rounded-full border border-s opacity-20" />
        <div className="relative flex flex-col gap-6">
          <Breadcrumbs items={[{ href: "/materias", label: t.nav.subjects }]} />
          <EditableHeader
            id={subject.id}
            field="name"
            value={subject.name}
            labels={{ rename: s.rename, renameTitle: s.renameTitle, delete: s.delete }}
            rename={renameSubject}
            remove={deleteSubject}
            deleteWarning={s.deleteWarning(subject.topics.length)}
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-fg-soft">
              {t.count.topics(subject.topics.length)} · {t.count.pdfs(pdfTotal)}
            </p>
            {pdfTotal > 0 && (
              <Link
                href={`/consultas/nueva?materia=${subject.id}`}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-[18px] text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
              >
                <ChatIcon size={16} />
                {t.consultas.askKora}
              </Link>
            )}
          </div>
        </div>
      </header>

      {subject.topics.length === 0 ? (
        <EmptyState
          illustration={<NotesIllustration />}
          title={s.emptyTitle}
          action={topicDialog(s.emptyAction)}
          footer={s.emptyTip}
        >
          {s.emptyBody}
        </EmptyState>
      ) : (
        <section aria-labelledby="temas" className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id="temas" className="font-display text-[28px] tracking-tight">
              {s.topicsHeading}
            </h2>
            {topicDialog(s.newTopic, "secondary")}
          </div>
          <ol className="flex flex-col gap-3">
            {subject.topics.map((topic, i) => {
              const count = topic.materials[0]?.count ?? 0;
              return (
                <li key={topic.id}>
                  <Link
                    href={`/temas/${topic.id}`}
                    className="group flex items-center gap-5 rounded-[22px] border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong hover:bg-raised sm:px-6"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-s-cover font-display text-lg italic text-s">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-display text-[19px]">{topic.title}</span>
                    <span className="shrink-0 text-[13px] text-muted">{t.count.pdfs(count)}</span>
                    <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
