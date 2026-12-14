import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CreateDialog } from "@/components/create-dialog";
import { SubjectCard } from "@/components/subject-card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, Skeleton } from "@/components/ui/feedback";
import {
  ArrowRightIcon,
  BookIcon,
  ChatIcon,
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  SchoolIcon,
  SparkIcon,
} from "@/components/ui/icons";
import { WelcomeTour } from "@/components/welcome-tour";
import { getSessionUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { createSubject } from "./materias/actions";

export default function Home() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const { user, supabase } = await getSessionUser();
  if (!user) return <Landing />;

  const [{ data: subjects }, { data: recent }, { count: readyCount }] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, color, topics(count), materials(count)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("materials")
      .select("id, title, topic_id, topics(title), subjects(name), ai_outputs(kind, status, owner_id, created_at)")
      .eq("uploaded_by", user.id)
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("ai_outputs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready"),
  ]);

  const list = subjects ?? [];
  const firstName = user.name?.split(/\s+/)[0];
  const topicTotal = list.reduce((n, s) => n + (s.topics[0]?.count ?? 0), 0);
  const steps = [
    { label: "Crear una materia", done: list.length > 0 },
    { label: "Armar un tema", done: topicTotal > 0 },
    { label: "Subir tu primer PDF", done: (recent?.length ?? 0) > 0 },
    { label: "Leer tu primer resumen", done: (readyCount ?? 0) > 0 },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-10 px-5 py-10 sm:px-8 sm:py-12">
      <WelcomeTour userId={user.id} firstName={firstName} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            {firstName ? `Hola, ${firstName}` : "Hola"}
          </h1>
          <p className="text-muted">
            {list.length === 0
              ? "Arranquemos armando tu primera materia."
              : "Esto es lo que tenés para estudiar."}
          </p>
        </div>
        <CreateDialog
          action={createSubject}
          name="name"
          label="Nombre de la materia"
          placeholder="Ej.: Análisis Matemático I"
          title="Nueva materia"
          description="Después vas a poder armar temas adentro y subir tus PDFs."
          triggerLabel="Nueva materia"
          submitLabel="Crear materia"
          tour="new-subject"
        />
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-10">
          {recent && recent.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle>Seguí donde dejaste</SectionTitle>
              <ul className="flex flex-col gap-3">
                {recent.map((m) => {
                  const s = m.ai_outputs
                    .filter((o) => o.kind === "summary" && o.owner_id === user.id)
                    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
                  const ready = s?.status === "ready";
                  return (
                    <li key={m.id}>
                      <Link
                        href={`/temas/${m.topic_id}`}
                        className="group flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong hover:bg-subtle"
                      >
                        <span
                          className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
                            ready ? "bg-accent-soft text-accent-text" : "bg-hover text-muted"
                          }`}
                        >
                          <FileIcon size={22} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-semibold">{m.title}</span>
                          <span className="truncate text-[13px] text-muted">
                            {m.subjects?.name} · {m.topics?.title}
                          </span>
                        </span>
                        {ready ? (
                          <Badge tone="success">Resumen listo</Badge>
                        ) : s?.status === "failed" ? (
                          <Badge tone="danger">No se pudo resumir</Badge>
                        ) : s ? (
                          <Badge tone="info">Resumiendo</Badge>
                        ) : null}
                        <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <SectionTitle>Tus materias</SectionTitle>
              {list.length > 0 && (
                <Link href="/materias" className="text-sm font-medium text-muted hover:text-fg">
                  Ver todas
                </Link>
              )}
            </div>
            {list.length === 0 ? (
              <EmptyState icon={<BookIcon size={28} />} title="Todavía no tenés materias">
                Creá la primera con el botón “Nueva materia”. Adentro vas a poder armar temas y subir tus apuntes.
              </EmptyState>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.slice(0, 6).map((s) => (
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
            )}
          </section>
        </div>

        {doneCount < steps.length && (
          <aside
            data-tour="getting-started"
            aria-labelledby="primeros-pasos"
            className="flex flex-[1_1_300px] flex-col gap-4 rounded-2xl border border-line bg-surface p-6"
          >
            <div className="flex items-center justify-between">
              <h2 id="primeros-pasos" className="font-display text-lg font-semibold">
                Primeros pasos
              </h2>
              <span className="text-[13px] text-muted">
                {doneCount} de {steps.length}
              </span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-hover"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={doneCount}
              aria-label="Avance de primeros pasos"
            >
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
            <ul className="flex flex-col text-sm">
              {steps.map((s) => (
                <li key={s.label} className={`flex items-center gap-3 py-2 ${s.done ? "text-faint line-through" : ""}`}>
                  {s.done ? (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                      <CheckIcon size={12} />
                    </span>
                  ) : (
                    <span className="size-5 shrink-0 rounded-full border-2 border-line-strong" />
                  )}
                  <span>
                    <span className="sr-only">{s.done ? "Hecho: " : "Pendiente: "}</span>
                    {s.label}
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </main>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-xl font-semibold">{children}</h2>;
}

const features = [
  {
    icon: <SparkIcon size={22} />,
    title: "Resúmenes con IA",
    body: "Subí tus PDFs y obtené idea central, puntos clave, glosario y preguntas de repaso.",
  },
  {
    icon: <FolderIcon size={22} />,
    title: "Materias y temas",
    body: "Organizá tu cursada por materia y por tema, a tu manera.",
  },
  {
    icon: <ChatIcon size={22} />,
    title: "Chat de aula",
    body: "Consultas entre alumnos y profesores, en tiempo real.",
    soon: true,
  },
  {
    icon: <SchoolIcon size={22} />,
    title: "Aulas públicas",
    body: "Universidades y profesores publican contenido para todo el curso.",
    soon: true,
  },
];

function Landing() {
  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-16 px-5 py-16 sm:px-8 sm:py-24">
      <section className="flex max-w-2xl flex-col gap-6">
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent-text">
          Tu espacio de estudio con IA
        </p>
        <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-[56px]">
          Subí tus apuntes. Estudiá con resúmenes hechos a tu medida.
        </h1>
        <p className="text-lg text-muted">
          kora ordena tus materias y temas, y convierte cada PDF en un resumen claro para repasar antes del parcial.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/registro" variant="primary" icon={<ArrowRightIcon />} className="flex-row-reverse">
            Crear cuenta gratis
          </ButtonLink>
          <ButtonLink href="/ingresar" variant="secondary">
            Ya tengo cuenta
          </ButtonLink>
        </div>
      </section>

      <ul className="grid gap-4 sm:grid-cols-2">
        {features.map((f) => (
          <li key={f.title} className="flex gap-4 rounded-2xl border border-line bg-surface p-6">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              {f.icon}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="flex items-center gap-2 font-semibold">
                {f.title}
                {f.soon && <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] font-medium text-muted">Pronto</span>}
              </h2>
              <p className="text-sm text-muted">{f.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

function HomeSkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-10 px-5 py-10 sm:px-8 sm:py-12" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    </main>
  );
}
