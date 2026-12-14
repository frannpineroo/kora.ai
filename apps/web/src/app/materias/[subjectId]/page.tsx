import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CreateDialog } from "@/components/create-dialog";
import { EditableHeader } from "@/components/editable-header";
import { DetailSkeleton } from "@/components/detail-skeleton";
import { EmptyState } from "@/components/ui/feedback";
import { ChevronRightIcon, FolderIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { createTopic, deleteSubject, renameSubject } from "../actions";

export default function SubjectPage({ params }: PageProps<"/materias/[subjectId]">) {
  return (
    <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col gap-8 px-5 py-10 sm:px-8">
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
    .select("id, name, topics(id, title, created_at, materials(count))")
    .eq("id", subjectId)
    .order("created_at", { referencedTable: "topics", ascending: true })
    .maybeSingle();
  if (!subject) notFound();

  const newTopic = (
    <CreateDialog
      action={createTopic}
      name="title"
      label="Nombre del tema"
      placeholder="Ej.: Unidad 1: Límites"
      title="Nuevo tema"
      description={`Dentro de ${subject.name}. Después subís tus PDFs adentro.`}
      triggerLabel="Nuevo tema"
      submitLabel="Crear tema"
      hidden={{ subject_id: subject.id }}
    />
  );

  return (
    <>
      <header className="flex flex-col gap-3">
        <Breadcrumbs items={[{ href: "/materias", label: "Materias" }]} />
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
      </header>

      {subject.topics.length === 0 ? (
        <EmptyState icon={<FolderIcon size={28} />} title="Esta materia todavía no tiene temas" action={newTopic}>
          Armá un tema por unidad o por clase, y adentro subí los PDFs que quieras resumir.
        </EmptyState>
      ) : (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">
              Temas · {subject.topics.length}
            </h2>
            {newTopic}
          </div>
          <ul className="flex flex-col gap-2">
            {subject.topics.map((t) => {
              const count = t.materials[0]?.count ?? 0;
              return (
                <li key={t.id}>
                  <Link
                    href={`/temas/${t.id}`}
                    className="group flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong hover:bg-subtle"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-hover text-muted">
                      <FolderIcon size={20} />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.title}</span>
                    <span className="shrink-0 text-[13px] text-muted">{count === 1 ? "1 PDF" : `${count} PDFs`}</span>
                    <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
