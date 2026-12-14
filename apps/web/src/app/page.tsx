import Link from "next/link";
import { Suspense } from "react";
import { Greeting } from "@/components/greeting";
import { GuestHeader } from "@/components/guest-header";
import { HeroArt } from "@/components/hero-art";
import { ShelfIllustration, UploadIllustration } from "@/components/illustrations";
import { NewSubjectButton, NewSubjectTile } from "@/components/new-subject";
import { SubjectCard } from "@/components/subject-card";
import type { SummaryContent } from "@/components/summary-view";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { ArrowRightIcon, CheckIcon, ChatIcon, FolderIcon, SparkIcon } from "@/components/ui/icons";
import { WelcomeTour } from "@/components/welcome-tour";
import { getSessionUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";

export default function Home() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

const MAIN = "flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10";

async function HomeContent() {
  const { user, supabase } = await getSessionUser();
  if (!user) return <Landing />;

  const [{ data: subjects }, { data: latest }, { count: readyCount }, { count: materialCount }] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, color, topics(count), materials(count)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("ai_outputs")
      .select("id, content, material_id, topic_id, materials(title), topics(title), subjects(id, name, color)")
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ai_outputs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready"),
    supabase.from("materials").select("id", { count: "exact", head: true }).eq("uploaded_by", user.id),
  ]);

  const list = subjects ?? [];
  const firstName = user.name?.split(/\s+/)[0];
  const topicTotal = list.reduce((n, s) => n + (s.topics[0]?.count ?? 0), 0);
  const steps = [
    { label: "Crear una materia", hint: "El lugar de cada cursada", done: list.length > 0 },
    { label: "Armar un tema", hint: "Una unidad o un parcial", done: topicTotal > 0 },
    { label: "Subir tu primer PDF", hint: "Apuntes, papers o filminas", done: (materialCount ?? 0) > 0 },
    { label: "Leer tu primer resumen", hint: "Idea central y repaso", done: (readyCount ?? 0) > 0 },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const summary = latest?.content as SummaryContent | undefined;

  return (
    <main className={MAIN}>
      <WelcomeTour userId={user.id} firstName={firstName} />

      <header className="flex flex-wrap items-end justify-between gap-5">
        <Greeting firstName={firstName} />
        <NewSubjectButton />
      </header>

      <div className={`grid gap-6 ${doneCount < steps.length ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        {latest && summary?.summary ? (
          <ContinueCard
            topicId={latest.topic_id}
            materialId={latest.material_id}
            title={summary.summary.titulo || latest.materials?.title || "Tu último resumen"}
            idea={summary.summary.idea_central}
            questions={summary.summary.preguntas_repaso.length}
            subject={latest.subjects}
            topicTitle={latest.topics?.title}
          />
        ) : (
          <section className="flex flex-col items-center gap-6 rounded-[28px] border border-line bg-surface p-8 sm:flex-row sm:p-10">
            <div className="shrink-0">
              <UploadIllustration />
            </div>
            <div className="flex flex-col gap-3 text-center sm:text-left">
              <p className="text-[13px] font-semibold text-accent-text">Tu primer resumen</p>
              <h2 className="font-display text-[28px] leading-tight tracking-tight">
                Subí un PDF y kora lo convierte en material para estudiar
              </h2>
              <p className="max-w-lg text-[15px] text-muted">
                Idea central, puntos clave, glosario y preguntas de repaso, con las páginas de donde sale cada cosa.
              </p>
            </div>
          </section>
        )}

        {doneCount < steps.length && <GettingStarted steps={steps} doneCount={doneCount} />}
      </div>

      <section aria-labelledby="tus-materias" className="flex flex-col gap-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="tus-materias" className="font-display text-[28px] tracking-tight">
            Tus materias
          </h2>
          {list.length > 0 && (
            <Link href="/materias" className="text-sm font-medium text-muted transition-colors hover:text-fg">
              Ver todas
            </Link>
          )}
        </div>
        {list.length === 0 ? (
          <EmptyState
            illustration={<ShelfIllustration />}
            title="Todavía no tenés materias"
            action={<NewSubjectButton label="Crear mi primera materia" />}
          >
            Cada materia tiene su color, sus temas y sus apuntes. Empezá por la que estés cursando ahora.
          </EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {list.slice(0, 7).map((s) => (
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
        )}
      </section>
    </main>
  );
}

function ContinueCard({
  topicId,
  materialId,
  title,
  idea,
  questions,
  subject,
  topicTitle,
}: {
  topicId: string | null;
  materialId: string | null;
  title: string;
  idea: string;
  questions: number;
  subject: { id: string; name: string; color: string | null } | null;
  topicTitle?: string;
}) {
  const color = subject ? subjectColor(subject.id, subject.color) : "celeste";
  const href = topicId ? `/temas/${topicId}${materialId ? `?pdf=${materialId}` : ""}` : "/materias";
  return (
    <section
      data-subject={color}
      aria-labelledby="seguir-estudiando"
      className="relative flex flex-col gap-5 overflow-hidden rounded-[28px] border border-line bg-surface p-7 sm:p-9"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-s" />
      <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <span className="font-semibold text-accent-text">Seguir estudiando</span>
        {subject && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-[4px] bg-s" />
              {subject.name}
            </span>
          </>
        )}
        {topicTitle && (
          <>
            <span aria-hidden="true">·</span>
            <span>{topicTitle}</span>
          </>
        )}
      </p>
      <h2 id="seguir-estudiando" className="font-display text-[30px] leading-[1.15] tracking-tight">
        {title}
      </h2>
      {idea && (
        <blockquote className="rounded-[20px] border-l-[3px] border-accent bg-quote px-6 py-5">
          <p className="mb-1.5 text-xs font-semibold text-accent-text">Idea central</p>
          <p className="font-display text-lg leading-snug">{idea}</p>
        </blockquote>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={href} variant="primary">
          Seguir leyendo
        </ButtonLink>
        {questions > 0 && topicId && (
          <ButtonLink
            href={`/temas/${topicId}?${materialId ? `pdf=${materialId}&` : ""}vista=preguntas`}
            variant="secondary"
          >
            {questions === 1 ? "1 pregunta de repaso" : `${questions} preguntas de repaso`}
          </ButtonLink>
        )}
      </div>
    </section>
  );
}

function GettingStarted({
  steps,
  doneCount,
}: {
  steps: { label: string; hint: string; done: boolean }[];
  doneCount: number;
}) {
  const pct = Math.round((doneCount / steps.length) * 100);
  const next = steps.findIndex((s) => !s.done);
  return (
    <aside
      data-tour="getting-started"
      aria-labelledby="primeros-pasos"
      className="flex flex-col gap-5 rounded-[28px] border border-line bg-surface p-7"
    >
      <div className="flex items-center gap-4">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneCount}
          aria-label="Avance de primeros pasos"
          className="relative grid size-14 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--accent) ${pct}%, var(--hover) 0)` }}
        >
          <span className="grid size-11 place-items-center rounded-full bg-surface text-[13px] font-semibold">
            {doneCount}/{steps.length}
          </span>
        </div>
        <div className="flex flex-col">
          <h2 id="primeros-pasos" className="font-display text-[22px] leading-tight">
            Primeros pasos
          </h2>
          <p className="text-[13px] text-muted">Cuatro pasos para arrancar</p>
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {steps.map((s, i) => (
          <li
            key={s.label}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${i === next ? "bg-hover" : ""}`}
          >
            {s.done ? (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                <CheckIcon size={13} />
              </span>
            ) : (
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-semibold ${
                  i === next ? "border-accent text-accent-text" : "border-line-strong text-faint"
                }`}
              >
                {i + 1}
              </span>
            )}
            <span className="flex min-w-0 flex-col">
              <span className={`text-sm font-medium ${s.done ? "text-faint line-through" : ""}`}>
                <span className="sr-only">{s.done ? "Hecho: " : "Pendiente: "}</span>
                {s.label}
              </span>
              {i === next && <span className="text-xs text-muted">{s.hint}</span>}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

const features = [
  {
    color: "celeste",
    icon: <SparkIcon size={22} />,
    title: "Resúmenes que se leen bien",
    body: "Idea central, puntos clave, glosario y preguntas de repaso de cada PDF, con las páginas de donde sale todo.",
  },
  {
    color: "turquesa",
    icon: <FolderIcon size={22} />,
    title: "Tu cursada en orden",
    body: "Materias con su color, temas por unidad o por parcial, y tus apuntes siempre a mano.",
  },
  {
    color: "arena",
    icon: <ChatIcon size={22} />,
    title: "Aulas con tus profes",
    body: "Pronto: contenido publicado por la cátedra y consultas en tiempo real.",
  },
] as const;

function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <GuestHeader />
      <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-20 px-5 pb-20 pt-10 sm:px-10 lg:pt-16">
        <section className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="flex flex-col gap-7">
            <p className="text-[13px] font-semibold text-accent-text">Tu espacio de estudio con IA</p>
            <h1 className="font-display text-[44px] font-normal leading-[1.04] tracking-tight sm:text-[64px]">
              Tus apuntes de la facu, convertidos en <em className="text-accent-text">material para estudiar</em>.
            </h1>
            <p className="max-w-xl text-lg text-muted">
              Subí tus PDFs, ordenalos por materia y tema, y repasá con resúmenes claros antes de cada parcial.
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/registro" variant="primary" icon={<ArrowRightIcon />} className="flex-row-reverse">
                Crear cuenta gratis
              </ButtonLink>
              <ButtonLink href="/ingresar" variant="secondary">
                Ya tengo cuenta
              </ButtonLink>
            </div>
          </div>
          <div className="hidden justify-center lg:flex">
            <HeroArt />
          </div>
        </section>

        <ul className="grid gap-5 md:grid-cols-3">
          {features.map((f) => (
            <li key={f.title} data-subject={f.color} className="flex flex-col gap-4 rounded-[28px] border border-line bg-surface p-7">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-s-cover text-s">{f.icon}</span>
              <h2 className="font-display text-[22px] leading-tight">{f.title}</h2>
              <p className="text-[15px] text-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <main className={MAIN} aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-80" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-[280px] rounded-[28px]" />
        <Skeleton className="h-[280px] rounded-[28px]" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-[248px] rounded-[24px]" />
        <Skeleton className="h-[248px] rounded-[24px]" />
        <Skeleton className="h-[248px] rounded-[24px]" />
      </div>
    </main>
  );
}
