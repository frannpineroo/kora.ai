import type { Metadata } from "next";
import { Suspense } from "react";
import { ShelfIllustration } from "@/components/illustrations";
import { NewSubjectButton, NewSubjectTile } from "@/components/new-subject";
import { SubjectCard } from "@/components/subject-card";
import { Alert, EmptyState, Skeleton } from "@/components/ui/feedback";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";

export const metadata: Metadata = { title: "Mis materias · kora.ai" };

export default function SubjectsPage() {
  return (
    <main className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-4xl font-normal leading-[1.05] tracking-tight sm:text-[48px]">Mis materias</h1>
          <p className="text-[15px] text-muted">Cada materia tiene sus temas, y cada tema tus PDFs y resúmenes.</p>
        </div>
        <NewSubjectButton />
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
    .order("created_at", { ascending: true });

  if (error) {
    return (
      <Alert title="No se pudieron cargar tus materias">
        Revisá tu conexión y recargá la página. ({error.message})
      </Alert>
    );
  }
  if (!subjects?.length) {
    return (
      <EmptyState
        illustration={<ShelfIllustration />}
        title="Todavía no tenés materias"
        action={<NewSubjectButton label="Crear mi primera materia" />}
      >
        Creá la primera, por ejemplo “Análisis Matemático I”. Adentro vas a poder armar temas y subir tus apuntes.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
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
      <li>
        <NewSubjectTile />
      </li>
    </ul>
  );
}

function SubjectGridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      <span className="sr-only">Cargando materias…</span>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[248px] rounded-[24px]" />
      ))}
    </div>
  );
}
