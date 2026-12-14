import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CreateForm } from "@/components/create-form";
import { requireUser } from "@/lib/auth";
import { createSubject } from "./actions";

export const metadata: Metadata = { title: "Mis materias · kora.ai" };

export default function SubjectsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Mis materias</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Creá una materia, adentro armá temas y subí tus PDFs para resumirlos.
        </p>
      </header>
      <CreateForm action={createSubject} name="name" placeholder="Ej.: Análisis Matemático I" submitLabel="Crear materia" />
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando materias…</p>}>
        <SubjectList />
      </Suspense>
    </main>
  );
}

async function SubjectList() {
  const { supabase, user } = await requireUser();
  const { data: subjects, error } = await supabase
    .from("subjects")
    .select("id, name, topics(count)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return <p className="text-sm text-red-600">No se pudieron cargar las materias: {error.message}</p>;
  if (!subjects?.length) return <p className="text-sm text-zinc-500">Todavía no tenés materias.</p>;

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {subjects.map((s) => {
        const count = s.topics[0]?.count ?? 0;
        return (
          <li key={s.id}>
            <Link
              href={`/materias/${s.id}`}
              className="block rounded-xl border border-black/10 p-4 hover:bg-black/[.03] dark:border-white/15 dark:hover:bg-white/[.04]"
            >
              <p className="font-medium">{s.name}</p>
              <p className="text-sm text-zinc-500">{count === 1 ? "1 tema" : `${count} temas`}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
