"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { deleteConversation } from "@/app/consultas/actions";
import { KoraMark } from "@/components/logo";
import { Alert } from "@/components/ui/feedback";
import type { AnswerStatus, ChatMessage, CitationSource, MessageMeta, Readiness, TutorStreamEvent } from "@/lib/tutor-types";
import { AnswerText } from "./answer-text";
import { ReadinessBar, readinessSummary } from "./readiness";
import { SourcesPanel } from "./sources-panel";

export type TutorSubject = { id: string; name: string; color: string };
export type TutorTopic = { id: string; title: string };
export type TutorSuggestion = { question: string; topicTitle: string; topicId: string | null };

type Pending = {
  step: "sending" | "reading" | "searching" | "writing";
  sources: CitationSource[];
  searched: number;
  text: string;
  notFound: boolean;
  mode: "notes" | "general";
};

/** Pantalla de consultas: conversación con kora sobre los apuntes de una materia. */
export function TutorChat({
  subject,
  topics,
  initialTopicId,
  conversation,
  initialMessages,
  suggestions,
  initialReadiness,
  enabled,
}: {
  subject: TutorSubject;
  topics: TutorTopic[];
  initialTopicId: string | null;
  conversation: { id: string; title: string } | null;
  initialMessages: ChatMessage[];
  suggestions: TutorSuggestion[];
  initialReadiness: Readiness[];
  enabled: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [conv, setConv] = useState(conversation);
  const [topicId, setTopicId] = useState<string | null>(initialTopicId);
  const [pending, setPendingState] = useState<Pending | null>(null);
  // Copia síncrona de pending, para leerla al cortar el stream sin efectos dentro de un updater.
  const pendingRef = useRef<Pending | null>(null);
  const setPending = useCallback((next: Pending | null | ((p: Pending | null) => Pending | null)) => {
    pendingRef.current = typeof next === "function" ? next(pendingRef.current) : next;
    setPendingState(pendingRef.current);
  }, []);
  const [error, setError] = useState<{ message: string; canRetry: boolean } | null>(null);
  const [draft, setDraft] = useState("");
  const [selectedAnswer, setSelectedAnswer] = useState<ChatMessage["id"] | null>(null);
  const [openChunk, setOpenChunk] = useState<number | null>(null);
  const [drawer, setDrawer] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  const readiness = useReadiness(subject.id, initialReadiness, enabled);
  const summary = readinessSummary(readiness);
  const busy = pending !== null;
  const scopeTitle = topics.find((t) => t.id === topicId)?.title;
  const empty = messages.length === 0 && !pending;

  // Fuentes del panel: las de la respuesta elegida, o las de la última.
  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");
  const panelAnswer = messages.find((m) => m.id === selectedAnswer) ?? lastAnswer;
  const panelSources = pending ? pending.sources : (panelAnswer?.meta?.sources ?? []);
  const panelStatus = pending ? undefined : panelAnswer?.meta?.status;

  // Se baja solo mientras la persona no haya subido a releer.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [busy]);

  const ask = async (opts: { question?: string; regenerate?: boolean; mode?: "notes" | "general"; topicId?: string | null }) => {
    if (busy) return;
    const question = opts.question?.trim() ?? "";
    if (!opts.regenerate && !question) return;
    const scope = opts.topicId !== undefined ? opts.topicId : topicId;
    const mode = opts.mode ?? "notes";
    setError(null);
    setOpenChunk(null);
    setSelectedAnswer(null);
    stickToBottom.current = true;

    if (opts.regenerate) {
      // Se saca la última respuesta: kora vuelve a contestar la misma pregunta.
      setMessages((ms) => {
        const i = ms.findLastIndex((m) => m.role === "user");
        return i < 0 ? ms : ms.slice(0, i + 1);
      });
    } else {
      setMessages((ms) => [...ms, { id: `tmp-${Date.now()}`, role: "user", body: question, createdAt: new Date().toISOString() }]);
      setDraft("");
    }
    setPending({ step: "sending", sources: [], searched: 0, text: "", notFound: false, mode });

    const controller = new AbortController();
    abortRef.current = controller;
    let createdConversation = false;
    let userSaved = Boolean(opts.regenerate);
    let finished = false;

    try {
      const res = await fetch("/api/consultas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: conv?.id,
          subjectId: subject.id,
          topicId: scope,
          question,
          mode,
          regenerate: opts.regenerate,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "No pude enviar la pregunta. Probá de nuevo.");
      }

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as TutorStreamEvent;
          switch (ev.type) {
            case "conversation":
              createdConversation = true;
              setConv({ id: ev.id, title: ev.title });
              window.history.replaceState(null, "", `/consultas/${ev.id}`);
              break;
            case "user_message":
              userSaved = true;
              setMessages((ms) => ms.map((m, i) => (i === ms.length - 1 && m.role === "user" ? { ...m, id: ev.id } : m)));
              break;
            case "status":
              setPending((p) => p && { ...p, step: ev.step });
              break;
            case "sources":
              setPending((p) => p && { ...p, sources: ev.sources, searched: ev.searched });
              break;
            case "not_found":
              setPending((p) => p && { ...p, notFound: true });
              break;
            case "delta":
              setPending((p) => p && { ...p, step: "writing", text: p.text + ev.text });
              break;
            case "done":
              finished = true;
              setMessages((ms) => [...ms, ev.message]);
              setPending(null);
              break;
            case "error":
              throw new Error(ev.message);
          }
        }
      }
      if (!finished) throw new Error("Se cortó la conexión antes de terminar la respuesta.");
      if (createdConversation) router.refresh();
    } catch (e) {
      const stopped = controller.signal.aborted;
      const p = pendingRef.current;
      if (p?.text) {
        // Se conserva lo que alcanzó a escribir (el servidor también lo guarda).
        const meta: MessageMeta = {
          status: p.mode === "general" ? "general" : p.notFound ? "not_found" : "grounded",
          sources: p.sources.filter((s) => p.text.includes(`[${s.n}]`)),
          topicId: scope,
          stopped: true,
        };
        setMessages((ms) => [...ms, { id: `tmp-a-${Date.now()}`, role: "assistant", body: p.text, meta, createdAt: new Date().toISOString() }]);
      }
      setPending(null);
      if (!stopped) setError({ message: e instanceof Error ? e.message : "Algo salió mal.", canRetry: userSaved });
      if (!userSaved && !stopped) {
        // La pregunta no llegó a guardarse: vuelve a la caja para reenviarla.
        setMessages((ms) => ms.slice(0, -1));
        setDraft(question);
      }
    } finally {
      abortRef.current = null;
    }
  };

  const onSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!draft.trim() || busy || !enabled) return;
    void ask({ question: draft });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit();
    }
  };

  const cite = (message: ChatMessage | null, source: CitationSource) => {
    if (message) setSelectedAnswer(message.id);
    setOpenChunk(source.chunkId);
    setDrawer(true);
  };

  const noPdfs = readiness.length === 0;
  const canAsk = enabled && !noPdfs;

  const panel = (onClose?: () => void) => (
    <SourcesPanel
      sources={panelSources}
      status={panelStatus}
      searching={pending !== null && pending.step !== "writing"}
      openChunk={openChunk}
      onOpenChunk={setOpenChunk}
      onClose={onClose}
    />
  );

  return (
    <div data-subject={subject.color} className="flex h-[calc(100dvh-4rem)] min-w-0 lg:h-dvh">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line px-5 py-4 sm:px-10 sm:py-5 lg:px-12">
          <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1.5">
            <nav aria-label="Ubicación" className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] bg-s" />
              <Link href={`/materias/${subject.id}`} className="truncate transition-colors hover:text-fg">
                {subject.name}
              </Link>
              <span aria-hidden="true" className="text-faint">/</span>
              <Link href="/consultas" className="transition-colors hover:text-fg">
                Consultas
              </Link>
            </nav>
            <h1 className="line-clamp-1 font-display text-[22px] font-normal leading-tight tracking-tight sm:line-clamp-2 sm:text-[30px]">
              {conv?.title ?? "Consulta nueva"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {conv && (
              <>
                <button
                  type="button"
                  onClick={() => setDrawer(true)}
                  className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-sm font-medium transition-colors hover:bg-hover xl:hidden"
                >
                  Fuentes
                </button>
                <button
                  type="button"
                  aria-label="Borrar esta consulta"
                  title="Borrar esta consulta"
                  onClick={() => {
                    if (window.confirm("¿Borrar esta consulta? No se puede deshacer.")) void deleteConversation(conv.id, "/consultas");
                  }}
                  className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-danger-text"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                  </svg>
                </button>
                <Link
                  href={`/consultas/nueva?materia=${subject.id}${topicId ? `&tema=${topicId}` : ""}`}
                  aria-label="Nueva consulta"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-3.5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover sm:px-[18px]"
                >
                  <span aria-hidden="true" className="text-base leading-none">+</span>
                  <span className="hidden sm:inline">Nueva consulta</span>
                </Link>
              </>
            )}
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto flex w-full max-w-[780px] flex-col gap-9 px-5 py-9 sm:px-10">
            {!enabled && (
              <Alert tone="warn" title="Las consultas todavía no están activadas">
                Falta cargar GEMINI_API_KEY y SUPABASE_SECRET_KEY en Vercel (Settings → Environment Variables) y volver a publicar.
              </Alert>
            )}

            {empty ? (
              <EmptyChat
                subjectName={subject.name}
                scopeTitle={scopeTitle}
                suggestions={suggestions}
                readiness={readiness}
                noPdfs={noPdfs}
                subjectId={subject.id}
                onPick={(s) => {
                  if (!canAsk || busy) return;
                  void ask({ question: s.question, topicId: s.topicId ?? topicId });
                }}
                disabled={!canAsk}
              />
            ) : (
              <>
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <UserBubble key={m.id} text={m.body} />
                  ) : (
                    <Answer
                      key={m.id}
                      message={m}
                      isLast={i === messages.length - 1 && !pending}
                      scopeTitle={topics.find((t) => t.id === m.meta?.topicId)?.title}
                      onCite={(s) => cite(m, s)}
                      onRetry={(o) => void ask({ regenerate: true, ...o })}
                      onAsk={(q) => void ask({ question: q })}
                      disabled={busy || !canAsk}
                    />
                  ),
                )}
                {pending && <PendingAnswer pending={pending} onCite={(s) => cite(null, s)} />}
                {error && (
                  <Alert
                    title={error.message}
                    action={
                      error.canRetry ? (
                        <button
                          type="button"
                          onClick={() => void ask({ regenerate: true })}
                          className="h-9 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
                        >
                          Reintentar
                        </button>
                      ) : undefined
                    }
                  />
                )}
              </>
            )}
          </div>
        </div>

        <form onSubmit={onSubmit} className="mx-auto w-full max-w-[780px] px-5 pb-5 sm:px-10 sm:pb-7">
          {!empty && summary.pending > 0 && (
            <p className="mb-2.5 text-center text-xs text-muted">
              Todavía estoy leyendo {summary.pending === 1 ? "1 PDF" : `${summary.pending} PDFs`}; entran en las próximas respuestas.
            </p>
          )}
          <div className="flex items-end gap-2 rounded-[28px] border border-line-strong bg-surface py-2.5 pl-3 pr-2.5 shadow-pop transition-colors focus-within:border-accent">
            {topics.length > 0 && (
              <label className="relative mb-0.5 flex h-10 shrink-0 items-center">
                <span className="sr-only">Buscar en</span>
                <select
                  value={topicId ?? ""}
                  onChange={(e) => setTopicId(e.target.value || null)}
                  disabled={busy}
                  className="h-10 max-w-[112px] appearance-none truncate rounded-full [field-sizing:content] bg-subtle py-0 pl-3.5 pr-8 text-[13px] font-medium text-fg-soft outline-none transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent sm:max-w-[220px]"
                >
                  <option value="">Toda la materia</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="pointer-events-none absolute right-3 text-muted">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </label>
            )}
            <label className="flex min-w-0 flex-1">
              <span className="sr-only">Tu pregunta</span>
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                maxLength={2000}
                disabled={!canAsk}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const el = e.target;
                  el.style.height = "auto";
                  el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
                }}
                onKeyDown={onKeyDown}
                // El foco se marca en todo el recuadro (focus-within), no en el textarea.
                style={{ outline: "none" }}
                placeholder={
                  noPdfs ? "Subí un PDF a esta materia para empezar a preguntar" : empty ? `Preguntá lo que quieras sobre ${subject.name}…` : "Seguí preguntando…"
                }
                className="max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-2 py-[10px] text-[15px] leading-normal text-fg outline-none placeholder:truncate placeholder:text-faint focus-visible:outline-none disabled:cursor-not-allowed"
              />
            </label>
            {busy ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Detener la respuesta"
                title="Detener"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-fg transition-colors hover:bg-hover"
              >
                <span aria-hidden="true" className="size-3 rounded-[3px] bg-current" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Enviar"
                disabled={!draft.trim() || !canAsk}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition-colors hover:bg-accent-hover disabled:bg-hover disabled:text-faint"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </button>
            )}
          </div>
          <p className="mt-2.5 hidden text-center text-xs text-faint sm:block">
            {empty
              ? "Enter para enviar · Shift + Enter para otra línea"
              : "kora responde con tus PDFs de esta materia y te muestra de qué página sale cada dato."}
          </p>
        </form>
      </section>

      {!empty && (
        <aside aria-label="Fuentes" className="hidden w-[380px] shrink-0 flex-col border-l border-line bg-sidebar xl:flex">
          {panel()}
        </aside>
      )}

      {/* Pantallas chicas: fuentes en un cajón. */}
      {drawer && !empty && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div className="absolute inset-0 bg-[var(--overlay)]" onClick={() => setDrawer(false)} aria-hidden="true" />
          <aside aria-label="Fuentes" className="relative flex h-full w-full max-w-[420px] animate-pop flex-col bg-sidebar shadow-pop">
            {panel(() => setDrawer(false))}
          </aside>
        </div>
      )}
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="max-w-[80%] self-end whitespace-pre-wrap rounded-[22px] rounded-br-md border border-line bg-raised px-[18px] py-3.5 leading-[1.55] text-fg">
      {text}
    </div>
  );
}

function Avatar() {
  return (
    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-s-cover text-s">
      <KoraMark className="h-3.5 w-auto" />
    </span>
  );
}

function Answer({
  message,
  isLast,
  scopeTitle,
  onCite,
  onRetry,
  onAsk,
  disabled,
}: {
  message: ChatMessage;
  isLast: boolean;
  scopeTitle?: string;
  onCite: (s: CitationSource) => void;
  onRetry: (o: { mode?: "notes" | "general"; topicId?: string | null }) => void;
  onAsk: (q: string) => void;
  disabled: boolean;
}) {
  const meta = message.meta;
  const status: AnswerStatus = meta?.status ?? "grounded";
  const sources = meta?.sources ?? [];
  const pdfs = new Set(sources.map((s) => s.materialId)).size;
  const [copied, setCopied] = useState(false);

  if (status === "not_found") {
    return (
      <article className="flex gap-4" aria-label="Respuesta de kora">
        <Avatar />
        <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-[22px] border border-warn-line bg-warn-soft px-5 py-[18px]">
          <span className="text-xs font-semibold text-warn-text">
            No está en tus apuntes{scopeTitle ? ` de «${scopeTitle}»` : ""}
          </span>
          <AnswerText text={message.body} sources={sources} onCite={onCite} lead={false} />
          {isLast && (
            <div className="flex flex-wrap gap-2">
              {meta?.topicId && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRetry({ topicId: null })}
                  className="h-9 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  Buscar en toda la materia
                </button>
              )}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRetry({ mode: "general", topicId: meta?.topicId ?? null })}
                className="h-9 rounded-full border border-line-strong px-4 text-[13px] font-medium text-fg transition-colors hover:bg-hover disabled:opacity-50"
              >
                Explicármelo igual, sin mis apuntes
              </button>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="flex gap-4" aria-label="Respuesta de kora">
      <Avatar />
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        {status === "general" && (
          <span className="w-fit rounded-full bg-info-soft px-3 py-1 text-xs font-semibold text-info-text">
            Explicación general · no sale de tus apuntes
          </span>
        )}
        <AnswerText text={message.body} sources={sources} onCite={onCite} />
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[13px] text-muted">
          {meta?.stopped && <span className="text-faint">Respuesta detenida ·</span>}
          {pdfs > 0 && (
            <>
              <span>Sale de {pdfs === 1 ? "1 PDF" : `${pdfs} PDFs`}</span>
              <span aria-hidden="true" className="text-line-strong">
                ·
              </span>
            </>
          )}
          <ActionPill
            onClick={() => {
              void navigator.clipboard.writeText(message.body.replace(/\s?(?:\[\d+\])+/g, "")).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              });
            }}
          >
            {copied ? "Copiado" : "Copiar"}
          </ActionPill>
          {isLast && (
            <>
              <ActionPill disabled={disabled} onClick={() => onRetry({ mode: status === "general" ? "general" : "notes", topicId: meta?.topicId ?? null })}>
                Responder de nuevo
              </ActionPill>
              <ActionPill disabled={disabled} onClick={() => onAsk("Explicalo más simple, con un ejemplo.")}>
                Explicalo más simple
              </ActionPill>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function ActionPill({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="h-8 rounded-full border border-line px-3 font-medium text-muted transition-colors hover:border-line-strong hover:bg-hover hover:text-fg disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function PendingAnswer({ pending, onCite }: { pending: Pending; onCite: (s: CitationSource) => void }) {
  const pdfs = new Set(pending.sources.map((s) => s.materialId)).size;
  const steps: { label: string; active: boolean }[] = [];
  if (pending.step === "reading") steps.push({ label: "Preparando tus PDFs nuevos", active: true });
  if (pending.step === "sending" || pending.step === "searching") steps.push({ label: "Buscando en tus apuntes", active: true });
  if (pending.step === "writing" || pending.sources.length) {
    steps.push({ label: pdfs ? `Busqué en ${pdfs === 1 ? "1 PDF" : `${pdfs} PDFs`}` : "Busqué en tus apuntes", active: false });
    if (pending.sources.length) steps.push({ label: `${pending.sources.length} fragmentos útiles`, active: false });
  }
  if (pending.step === "writing") steps.push({ label: "Escribiendo", active: true });

  return (
    <article className="flex gap-4" aria-label="kora está respondiendo" aria-busy="true">
      <Avatar />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap gap-2 text-[13px]" role="status">
          {steps.map((s) => (
            <span
              key={s.label}
              className={`flex h-[30px] items-center gap-2 rounded-full px-3 ${s.active ? "bg-accent-soft font-semibold text-accent-text" : "bg-surface text-muted"}`}
            >
              {s.active ? (
                <span aria-hidden="true" className="size-2.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
              ) : (
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              )}
              {s.label}
            </span>
          ))}
        </div>
        {pending.text ? (
          pending.notFound ? (
            <div className="rounded-[22px] border border-warn-line bg-warn-soft px-5 py-[18px]">
              <AnswerText text={pending.text} sources={pending.sources} onCite={onCite} streaming lead={false} />
            </div>
          ) : (
            <AnswerText text={pending.text} sources={pending.sources} onCite={onCite} streaming />
          )
        ) : (
          <div className="flex max-w-[420px] flex-col gap-2" aria-hidden="true">
            <span className="h-2.5 w-full animate-shimmer rounded-full bg-[linear-gradient(90deg,var(--subtle)_0,var(--hover)_50%,var(--subtle)_100%)] bg-[length:800px_100%]" />
            <span className="h-2.5 w-[72%] animate-shimmer rounded-full bg-[linear-gradient(90deg,var(--subtle)_0,var(--hover)_50%,var(--subtle)_100%)] bg-[length:800px_100%]" />
          </div>
        )}
      </div>
    </article>
  );
}

function EmptyChat({
  subjectName,
  subjectId,
  scopeTitle,
  suggestions,
  readiness,
  noPdfs,
  onPick,
  disabled,
}: {
  subjectName: string;
  subjectId: string;
  scopeTitle?: string;
  suggestions: TutorSuggestion[];
  readiness: Readiness[];
  noPdfs: boolean;
  onPick: (s: TutorSuggestion) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-9 pt-4 sm:pt-10">
      <div className="flex flex-col items-center gap-4 text-center">
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-s-cover text-s">
          <KoraMark className="h-6 w-auto" />
        </span>
        <span className="text-[13px] font-semibold text-muted">
          {subjectName}
          {scopeTitle ? ` · ${scopeTitle}` : ""}
        </span>
        <h2 className="font-display text-[36px] font-normal leading-[1.1] tracking-tight sm:text-[44px]">¿Qué querés entender hoy?</h2>
        <p className="max-w-[520px] leading-relaxed text-muted">
          Preguntá con tus palabras. Busco en tus PDFs de la materia y te muestro la página exacta de donde sale cada respuesta.
        </p>
      </div>

      {noPdfs ? (
        <div className="flex flex-col items-center gap-4 rounded-[24px] border border-dashed border-line-strong px-6 py-8 text-center">
          <p className="max-w-md text-sm text-muted">Esta materia todavía no tiene PDFs. Subí tus apuntes en un tema y vas a poder preguntarme sobre ellos.</p>
          <Link
            href={`/materias/${subjectId}`}
            className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            Ir a la materia
          </Link>
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {suggestions.map((s) => (
              <li key={s.question} className="flex">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onPick(s)}
                  className="flex w-full flex-col gap-2 rounded-[22px] border border-line bg-surface px-5 py-[18px] text-left text-[15px] font-medium leading-snug text-fg transition-colors hover:border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="text-xs font-semibold text-faint">{s.topicTitle}</span>
                  {s.question}
                </button>
              </li>
            ))}
          </ul>
          <ReadinessBar readiness={readiness} />
        </>
      )}
    </div>
  );
}

/** Estado de los PDFs de la materia; se actualiza solo mientras haya alguno procesándose. */
function useReadiness(subjectId: string, initial: Readiness[], enabled: boolean): Readiness[] {
  const [readiness, setReadiness] = useState(initial);
  const pending = useMemo(() => readinessSummary(readiness).pending > 0, [readiness]);
  const kicked = useRef(false);

  useEffect(() => {
    if (!enabled || !pending) return;
    let alive = true;
    const poll = async () => {
      const res = await fetch("/api/consultas/preparar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId, kick: !kicked.current }),
      }).catch(() => null);
      kicked.current = true;
      const data = (await res?.json().catch(() => null)) as { readiness?: Readiness[] } | null;
      if (alive && data?.readiness) setReadiness(data.readiness);
    };
    void poll();
    const t = setInterval(poll, 6000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [enabled, pending, subjectId]);

  return readiness;
}
