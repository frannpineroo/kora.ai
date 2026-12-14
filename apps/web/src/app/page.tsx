import Link from "next/link";
import { APP_NAME } from "@kora/shared";

const features = [
  {
    title: "Resúmenes con IA",
    body: "Subí PDFs, documentos y videos y obtené resúmenes para estudiar.",
  },
  {
    title: "Materias y temas",
    body: "Organizá tu cursada por materia y por tema, a tu manera.",
  },
  {
    title: "Chat de aula",
    body: "Consultas entre alumnos y profesores, en tiempo real.",
  },
  {
    title: "Aulas públicas",
    body: "Universidades y profesores publican contenido para todo el curso.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-6 py-24">
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          Tu espacio de estudio con agentes de IA.
        </p>
        <div className="flex gap-3">
          <Link
            href="/materias"
            className="rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white dark:bg-white dark:text-zinc-900"
          >
            Empezar
          </Link>
          <Link href="/registro" className="rounded-lg border border-black/15 px-4 py-2.5 dark:border-white/20">
            Crear cuenta
          </Link>
        </div>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {features.map((f) => (
          <li
            key={f.title}
            className="rounded-xl border border-black/10 p-5 dark:border-white/15"
          >
            <h2 className="font-medium">{f.title}</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {f.body}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
