import type { Summary } from "@kora/ai";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DetailSkeleton } from "@/components/detail-skeleton";
import { EditableHeader } from "@/components/editable-header";
import { ModuleView, type ModuleSource, type StudyContent } from "@/components/module/module-view";
import { shortTitle } from "@/components/subject/source-chip";
import type { SubjectItem } from "@/components/subject/types";
import { ButtonLink } from "@/components/ui/button";
import { ChatIcon } from "@/components/ui/icons";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { isModuleContent, MODULE_TABS, pageRanges, parseRefs, refRange, type ModuleTab, type SourceRef } from "@/lib/study";
import { subjectColor } from "@/lib/subject-color";
import { deleteTopic, renameTopic } from "@/app/materias/actions";

export default function TopicPage({ params, searchParams }: PageProps<"/[lang]/temas/[topicId]">) {
  return (
    <main className="flex w-full flex-1 flex-col gap-8 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <Suspense fallback={<DetailSkeleton />}>
        <Topic params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Topic({ params, searchParams }: Pick<PageProps<"/[lang]/temas/[topicId]">, "params" | "searchParams">) {
  const [{ topicId }, query] = await Promise.all([params, searchParams]);
  const [{ supabase, user }, t] = await Promise.all([requireUser(), getT()]);

  const { data: topic } = await supabase
    .from("topics")
    .select("id, title, description, origin, refs, position, subject_id, subjects(id, name, color)")
    .eq("id", topicId)
    .maybeSingle();
  if (!topic) notFound();

  const [{ data: outputs }, { data: materials }, { data: items }, { data: siblings }] = await Promise.all([
    supabase
      .from("ai_outputs")
      .select("id, topic_id, material_id, content, status, created_at")
      .eq("subject_id", topic.subject_id)
      .eq("owner_id", user.id)
      .eq("kind", "summary")
      .eq("status", "ready")
      .order("created_at", { ascending: false }),
    supabase
      .from("materials")
      .select("id, topic_id, kind, title, storage_path, external_url, page_count")
      .eq("subject_id", topic.subject_id)
      .order("created_at", { ascending: true }),
    supabase
      .from("subject_items")
      .select("id, topic_id, kind, title, body, url, due_on, difficulty, refs, position, origin, done_at")
      .eq("topic_id", topicId)
      .eq("kind", "exercise")
      .order("position", { ascending: true }),
    supabase.from("topics").select("id").eq("subject_id", topic.subject_id).eq("origin", "ai").order("position"),
  ]);

  const allMaterials = materials ?? [];
  const refs = parseRefs(topic.refs);
  const own = allMaterials.filter((m) => m.topic_id === topic.id);

  // Contenido de estudio: el resumen del módulo (organizado por la IA) o, en temas creados
  // a mano, el resumen de cada PDF del tema.
  const moduleOutput = (outputs ?? []).find((o) => o.topic_id === topic.id && isModuleContent(o.content));
  const contents: StudyContent[] = [];
  if (moduleOutput && isModuleContent(moduleOutput.content)) {
    const m = moduleOutput.content.module;
    contents.push({
      key: "module",
      label: "",
      idea: m.idea_central,
      points: m.puntos_clave,
      sections: m.secciones.map((s) => ({ title: s.titulo, body: s.resumen, ref: s.ref, label: s.ref ? refRange(s.ref) : "" })),
      glossary: m.glosario.map((g) => ({ term: g.termino, definition: g.definicion })),
      questions: m.preguntas.map((q) => ({ question: q.pregunta, answer: q.respuesta })),
    });
  } else {
    for (const mat of own) {
      const out = (outputs ?? []).find((o) => o.material_id === mat.id);
      const s = (out?.content as { summary?: Summary } | null)?.summary;
      if (!s) continue;
      contents.push({
        key: mat.id,
        label: shortTitle(mat.title, 36),
        title: s.titulo,
        idea: s.idea_central,
        points: s.puntos_clave,
        sections: s.secciones.map((sec) => {
          const pages = sec.paginas.filter((p) => p > 0);
          const ref: SourceRef | null = pages.length
            ? { material_id: mat.id, from: Math.min(...pages), to: Math.max(...pages) }
            : null;
          return { title: sec.titulo, body: sec.resumen, ref, label: pageRanges(pages) };
        }),
        glossary: s.glosario.map((g) => ({ term: g.termino, definition: g.definicion })),
        questions: s.preguntas_repaso.map((q) => ({ question: q, answer: "" })),
      });
    }
  }

  // Fuentes del módulo: las que cita y, en temas viejos, los PDFs que tiene adentro.
  const sourceIds = [...new Set([...refs.map((r) => r.material_id), ...own.map((m) => m.id)])];
  const sources: ModuleSource[] = sourceIds.flatMap((id) => {
    const m = allMaterials.find((x) => x.id === id);
    if (!m) return [];
    const ref = refs.find((r) => r.material_id === id);
    return [
      {
        id: m.id,
        title: m.title,
        kind: m.kind,
        storagePath: m.storage_path,
        url: m.external_url,
        pageCount: m.page_count,
        from: ref?.from ?? 0,
        to: ref?.to ?? 0,
      },
    ];
  });

  const index = topic.origin === "ai" ? (siblings ?? []).findIndex((s) => s.id === topic.id) + 1 : 0;
  const tab: ModuleTab = (MODULE_TABS as readonly string[]).includes(String(query.vista)) ? (query.vista as ModuleTab) : "resumen";
  const subjectName = topic.subjects?.name ?? t.subject.fallbackName;
  const madeFrom = sources
    .map((s) => (s.from ? `${shortTitle(s.title)} (${t.study.pages(refRange(s))})` : shortTitle(s.title)))
    .join(", ");

  return (
    <div data-subject={subjectColor(topic.subject_id, topic.subjects?.color)} className="flex flex-col gap-7">
      <header className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span aria-hidden="true" className="size-3 shrink-0 rounded-[5px] bg-s" />
          <Breadcrumbs
            items={[
              { href: "/materias", label: t.nav.subjects },
              { href: `/materias/${topic.subject_id}`, label: subjectName },
            ]}
          />
          {sources.length > 0 && (
            <ButtonLink
              // Los módulos de la IA citan páginas de PDFs de toda la materia: la consulta abarca la materia.
              href={
                topic.origin === "ai" || own.length === 0
                  ? `/consultas/nueva?materia=${topic.subject_id}`
                  : `/consultas/nueva?materia=${topic.subject_id}&tema=${topic.id}`
              }
              size="sm"
              className="ml-auto"
              icon={<ChatIcon size={15} />}
            >
              {topic.origin === "ai" ? t.consultas.askKora : t.consultas.askTopic}
            </ButtonLink>
          )}
        </div>
        {index > 0 && <p className="text-[13px] font-semibold text-s">{t.module.eyebrow(index)}</p>}
        <EditableHeader
          id={topic.id}
          field="title"
          value={topic.title}
          labels={{
            rename: t.topic.rename,
            renameTitle: topic.origin === "ai" ? t.module.renameTitle : t.topic.renameTitle,
            delete: topic.origin === "ai" ? t.module.delete : t.topic.delete,
          }}
          rename={renameTopic}
          remove={deleteTopic}
          deleteWarning={topic.origin === "ai" ? t.module.deleteWarning : t.topic.deleteWarning(own.length)}
        />
        {topic.description && <p className="max-w-[860px] text-[15px] leading-relaxed text-fg-soft">{topic.description}</p>}
        {madeFrom && <p className="text-[13.5px] text-muted">{t.module.madeFrom(madeFrom)}</p>}
      </header>

      <ModuleView
        topicId={topic.id}
        subjectId={topic.subject_id}
        initialTab={tab}
        contents={contents}
        exercises={(items ?? []) as SubjectItem[]}
        sources={sources}
        allSources={allMaterials.map((m) => ({ id: m.id, title: m.title }))}
      />
    </div>
  );
}
