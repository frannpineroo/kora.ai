import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShelfIllustration } from "@/components/illustrations";
import { NewSubjectButton } from "@/components/new-subject";
import { KoraMark } from "@/components/logo";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { ChevronRightIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";

export const metadata: Metadata = { title: "Consultas · kora.ai" };

export default function ConsultasPage() {
  return (
    <main className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-normal leading-[1.05] tracking-tight sm:text-[48px]">Consultas</h1>
        <p className="max-w-2xl text-[15px] text-muted">
          Preguntale a kora sobre tus apuntes. Cada respuesta te dice de qué PDF y de qué página sale.
        </p>
      </header>
      <Suspense fallback={<ConsultasSkeleton />}>
        <ConsultasList />
      </Suspense>
    </main>
  );
}

async function ConsultasList() {
  const { supabase, user } = await requireUser();
  const [{ data: subjects }, { data: conversations }] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, color, materials(count)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("conversations")
      .select("id, title, last_message_at, created_at, subjects(id, name, color)")
      .eq("kind", "ai_tutor")
      .eq("created_by", user.id)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(30),
  ]);

  if (!subjects?.length) {
    return (
      <EmptyState
        illustration={<ShelfIllustration />}
        title="Primero, una materia"
        action={<NewSubjectButton label="Crear mi primera materia" />}
      >
        Las consultas se hacen sobre los PDFs de una materia. Creá una, subí tus apuntes y volvé acá.
      </EmptyState>
    );
  }

  return (
    <>
      <section aria-labelledby="empezar" className="flex flex-col gap-4">
        <h2 id="empezar" className="font-display text-[24px] font-normal tracking-tight">
          Empezá una consulta
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((s) => {
            const pdfs = s.materials[0]?.count ?? 0;
            return (
              <li key={s.id} data-subject={subjectColor(s.id, s.color)}>
                <Link
                  href={`/consultas/nueva?materia=${s.id}`}
                  className="group flex items-center gap-4 rounded-[22px] border border-line bg-surface px-5 py-4 transition-colors hover:border-line-strong hover:bg-raised"
                >
                  <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-s-cover text-s">
                    <KoraMark className="h-4 w-auto" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-display text-[18px] leading-snug">{s.name}</span>
                    <span className="text-[13px] text-muted">
                      {pdfs === 0 ? "Sin PDFs todavía" : pdfs === 1 ? "1 PDF para consultar" : `${pdfs} PDFs para consultar`}
                    </span>
                  </span>
                  <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {conversations && conversations.length > 0 && (
        <section aria-labelledby="recientes" className="flex flex-col gap-4">
          <h2 id="recientes" className="font-display text-[24px] font-normal tracking-tight">
            Recientes
          </h2>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface">
            {conversations.map((c) => (
              <li key={c.id} data-subject={c.subjects ? subjectColor(c.subjects.id, c.subjects.color) : undefined}>
                <Link
                  href={`/consultas/${c.id}`}
                  className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-raised sm:px-6"
                >
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] bg-s" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-medium text-fg">{c.title ?? "Consulta"}</span>
                    <span className="truncate text-[13px] text-muted">{c.subjects?.name ?? "Materia borrada"}</span>
                  </span>
                  <time dateTime={c.last_message_at ?? c.created_at} className="shrink-0 text-[13px] text-faint">
                    {relativeDate(c.last_message_at ?? c.created_at)}
                  </time>
                  <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function relativeDate(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 7) return `Hace ${days} días`;
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
}

function ConsultasSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-7 w-56" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-[78px] rounded-[22px]" />
        <Skeleton className="h-[78px] rounded-[22px]" />
        <Skeleton className="h-[78px] rounded-[22px]" />
      </div>
    </div>
  );
}
