import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateForm } from "@/components/create-form";
import { requireUser } from "@/lib/auth";
import { EditableHeader } from "@/components/editable-header";
import { createTopic, deleteSubject, renameSubject } from "../actions";

export default function SubjectPage({ params }: PageProps<"/materias/[subjectId]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando la materia…</p>}>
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

  return (
    <>
      <header className="flex flex-col gap-1">
        <Link href="/materias" className="text-sm text-zinc-500 hover:underline">
          ← Mis materias
        </Link>
        <EditableHeader
          id={subject.id}
          field="name"
          value={subject.name}
          rename={renameSubject}
          remove={deleteSubject}
          deleteWarning={`Se borran la materia, sus ${subject.topics.length} temas y todos sus PDFs y resúmenes. No se puede deshacer.`}
        />
      </header>

      <CreateForm
        action={createTopic}
        name="title"
        placeholder="Ej.: Unidad 1: Límites"
        submitLabel="Crear tema"
        hidden={{ subject_id: subject.id }}
      />

      {subject.topics.length === 0 ? (
        <p className="text-sm text-zinc-500">Esta materia todavía no tiene temas.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {subject.topics.map((t) => {
            const count = t.materials[0]?.count ?? 0;
            return (
              <li key={t.id}>
                <Link
                  href={`/temas/${t.id}`}
                  className="flex items-center justify-between rounded-xl border border-black/10 p-4 hover:bg-black/[.03] dark:border-white/15 dark:hover:bg-white/[.04]"
                >
                  <span className="font-medium">{t.title}</span>
                  <span className="text-sm text-zinc-500">
                    {count === 1 ? "1 material" : `${count} materiales`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
