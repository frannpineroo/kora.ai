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
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { createTopic, deleteSubject, renameSubject } from "../actions";

export default function SubjectPage({ params }: PageProps<"/materias/[subjectId]">) {
  return (
    <main className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <Suspense fallback={<DetailSkeleton />}>
        <Subject params={params} />
      </Suspense>
    </main>
  );
}

async function Subject({ params }: Pick<PageProps<"/materias/[subjectId]">, "params">) {
  const { subjectId } = await params;
  const { supabase } = await requireUser();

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
      label="Nombre del tema"
      placeholder="Ej.: Unidad 1: Límites"
      title="Nuevo tema"
      description={`Dentro de ${subject.name}. Después subís tus PDFs adentro.`}
      triggerLabel={label}
      submitLabel="Crear tema"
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
          <Breadcrumbs items={[{ href: "/materias", label: "Mis materias" }]} />
          <EditableHeader
            id={subject.id}
            field="name"
            value={subject.name}
            noun="materia"
            rename={renameSubject}
            remove={deleteSubject}
            deleteWarning={`Se borran la materia, ${
              subject.topics.length === 1 ? "su tema" : `sus ${subject.topics.length} temas`
            } y todos sus PDFs y resúmenes. No se puede deshacer.`}
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-fg-soft">
              {subject.topics.length === 1 ? "1 tema" : `${subject.topics.length} temas`} ·{" "}
              {pdfTotal === 1 ? "1 PDF" : `${pdfTotal} PDFs`}
            </p>
            {pdfTotal > 0 && (
              <Link
                href={`/consultas/nueva?materia=${subject.id}`}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-[18px] text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
              >
                <ChatIcon size={16} />
                Preguntarle a kora
              </Link>
            )}
          </div>
        </div>
      </header>

      {subject.topics.length === 0 ? (
        <EmptyState
          illustration={<NotesIllustration />}
          title="Esta materia todavía no tiene temas"
          action={topicDialog("Crear el primer tema")}
          footer="Tip: un tema por unidad o por parcial funciona muy bien."
        >
          Armá un tema y adentro subí los PDFs que quieras convertir en resúmenes.
        </EmptyState>
      ) : (
        <section aria-labelledby="temas" className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id="temas" className="font-display text-[28px] tracking-tight">
              Temas
            </h2>
            {topicDialog("Nuevo tema", "secondary")}
          </div>
          <ol className="flex flex-col gap-3">
            {subject.topics.map((t, i) => {
              const count = t.materials[0]?.count ?? 0;
              return (
                <li key={t.id}>
                  <Link
                    href={`/temas/${t.id}`}
                    className="group flex items-center gap-5 rounded-[22px] border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong hover:bg-raised sm:px-6"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-s-cover font-display text-lg italic text-s">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-display text-[19px]">{t.title}</span>
                    <span className="shrink-0 text-[13px] text-muted">{count === 1 ? "1 PDF" : `${count} PDFs`}</span>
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
