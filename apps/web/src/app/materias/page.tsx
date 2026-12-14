import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateDialog } from "@/components/create-dialog";
import { SubjectCard } from "@/components/subject-card";
import { Alert, EmptyState, Skeleton } from "@/components/ui/feedback";
import { BookIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { createSubject } from "./actions";

export const metadata: Metadata = { title: "Mis materias · kora.ai" };

function NewSubject({ label = "Nueva materia" }: { label?: string }) {
  return (
    <CreateDialog
      action={createSubject}
      name="name"
      label="Nombre de la materia"
      placeholder="Ej.: Análisis Matemático I"
      title="Nueva materia"
      description="Después vas a poder armar temas adentro y subir tus PDFs."
      triggerLabel={label}
      submitLabel="Crear materia"
      tour="new-subject"
    />
  );
}

export default function SubjectsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-8 px-5 py-10 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Mis materias</h1>
          <p className="text-muted">Cada materia tiene temas, y cada tema tus PDFs y resúmenes.</p>
        </div>
        <NewSubject />
      </header>
      <Suspense fallback={<SubjectGridSkeleton />}>
        <SubjectList />
      </Suspense>
    </main>
  );
}

async function SubjectList() {
  const { supabase, user } = await requireUser();
  const { data: subjects, error } = await supabase
    .from("subjects")
    .select("id, name, color, topics(count), materials(count)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <Alert title="No se pudieron cargar tus materias">
        Revisá tu conexión y recargá la página. ({error.message})
      </Alert>
    );
  }
  if (!subjects?.length) {
    return (
      <EmptyState icon={<BookIcon size={28} />} title="Todavía no tenés materias">
        Creá la primera, por ejemplo “Análisis Matemático I”, y adentro vas a poder armar temas y subir tus apuntes.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {subjects.map((s) => (
        <li key={s.id}>
          <SubjectCard
            id={s.id}
            name={s.name}
            color={subjectColor(s.id, s.color)}
            topics={s.topics[0]?.count ?? 0}
            materials={s.materials[0]?.count ?? 0}
          />
        </li>
      ))}
    </ul>
  );
}

function SubjectGridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      <span className="sr-only">Cargando materias…</span>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
