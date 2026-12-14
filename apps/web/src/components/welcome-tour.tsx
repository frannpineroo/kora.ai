"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";

type Step = { target: string; title: string; body: string };

const STEPS: Step[] = [
  {
    target: "new-subject",
    title: "Empezá por una materia",
    body: "Tocá este botón y ponele el nombre de una materia que estés cursando. Adentro vas a armar temas y subir tus PDFs.",
  },
  {
    target: "getting-started",
    title: "Seguí tu avance",
    body: "Esta lista te lleva paso a paso hasta tu primer resumen con IA. Se va tildando sola a medida que avanzás.",
  },
  {
    target: "user-menu",
    title: "Tu cuenta",
    body: "Acá elegís el modo claro u oscuro, podés volver a ver este tour cuando quieras, o salir de kora.",
  },
];

const PAD = 6;
const GAP = 14;
const WIDTH = 330;

type Rect = { top: number; left: number; width: number; height: number };

function storageKey(userId: string) {
  return `kora:tour-visto:${userId}`;
}

function findTarget(name: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/**
 * Tour de bienvenida: la primera vez que alguien entra, oscurece la pantalla y
 * resalta paso a paso el botón que tiene que apretar. Se puede volver a ver
 * desde el menú de la cuenta (/?tour=1).
 */
export function WelcomeTour({ userId, firstName }: { userId: string; firstName?: string }) {
  // -1: cerrado · 0: bienvenida · 1..n: pasos · n+1: terminado (aviso)
  const [step, setStep] = useState(-1);
  const [rect, setRect] = useState<Rect | null>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [steps, setSteps] = useState<Step[]>(STEPS);

  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get("tour") === "1";
    if (forced) {
      const url = new URL(window.location.href);
      url.searchParams.delete("tour");
      window.history.replaceState(null, "", url);
    }
    let seen = false;
    try {
      seen = localStorage.getItem(storageKey(userId)) === "1";
    } catch {
      // Sin localStorage (modo privado estricto): mostrarlo igual.
    }
    if (forced || !seen) {
      // Solo los pasos cuyo botón está en pantalla.
      const id = window.setTimeout(() => {
        setSteps(STEPS.filter((s) => findTarget(s.target)));
        setStep(0);
      }, 400);
      return () => window.clearTimeout(id);
    }
  }, [userId]);

  // Reabrir el tour desde el menú de la cuenta estando ya en el inicio.
  useEffect(() => {
    const start = () => {
      setSteps(STEPS.filter((s) => findTarget(s.target)));
      setStep(0);
    };
    window.addEventListener("kora:tour", start);
    return () => window.removeEventListener("kora:tour", start);
  }, []);

  const finish = useCallback(
    (showToast: boolean) => {
      try {
        localStorage.setItem(storageKey(userId), "1");
      } catch {}
      setRect(null);
      setStep(showToast ? steps.length + 1 : -1);
    },
    [userId, steps.length],
  );

  const current = step >= 1 && step <= steps.length ? steps[step - 1] : null;

  // Medir el elemento resaltado y seguirlo si la página se mueve.
  useLayoutEffect(() => {
    if (!current) return;
    const el = findTarget(current.target);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    };
    measure();
    const onClick = () => finish(false);
    el.addEventListener("click", onClick);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener("click", onClick);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      ro.disconnect();
    };
  }, [current, finish]);

  useEffect(() => {
    if (step < 0 || step > steps.length) return;
    primary.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step, finish, steps.length]);

  // El aviso final se va solo.
  useEffect(() => {
    if (step !== steps.length + 1) return;
    const id = window.setTimeout(() => setStep(-1), 6000);
    return () => window.clearTimeout(id);
  }, [step, steps.length]);

  if (step < 0) return null;
  const total = steps.length;

  if (step === total + 1) {
    return (
      <div
        role="status"
        className="fixed inset-x-4 bottom-6 z-[70] mx-auto flex max-w-md animate-pop items-center gap-3 rounded-full border border-line bg-raised py-2.5 pl-3 pr-5 text-sm shadow-pop"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
          <CheckIcon size={14} />
        </span>
        <span className="flex-1">Listo. Podés volver a ver el tour desde tu cuenta.</span>
        <button type="button" onClick={() => setStep(-1)} className="font-semibold text-accent-text hover:underline">
          Cerrar
        </button>
      </div>
    );
  }

  if (step === 0) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--overlay)] p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          className="flex w-full max-w-[460px] animate-pop flex-col items-center gap-3.5 rounded-[28px] border border-line-strong bg-raised p-9 text-center shadow-pop"
        >
          <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-accent font-display text-2xl italic text-accent-fg">
            k
          </span>
          <h2 id="tour-title" className="font-display text-[30px] font-normal leading-tight tracking-tight">
            {firstName ? `Te damos la bienvenida a kora, ${firstName}` : "Te damos la bienvenida a kora"}
          </h2>
          <p className="text-muted">
            Te mostramos en {total === 1 ? "1 paso" : `${total} pasos`} cómo organizar tus materias y sacar resúmenes
            de tus PDFs con IA. Dura menos de un minuto.
          </p>
          <div className="mt-3 flex w-full flex-col-reverse gap-2.5 sm:flex-row">
            <Button full onClick={() => finish(false)}>
              Ahora no
            </Button>
            <Button ref={primary} full variant="primary" onClick={() => setStep(total ? 1 : total + 1)}>
              Empezar el tour
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!current || !rect) return null;

  // Ubicación del globo: abajo del botón si entra, si no arriba; centrado y sin salirse de la pantalla.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(WIDTH, vw - 32);
  const below = rect.top + rect.height + GAP + 220 < vh || rect.top < 240;
  const left = Math.max(16, Math.min(rect.left + rect.width / 2 - width / 2, vw - width - 16));
  const arrowLeft = Math.max(18, Math.min(rect.left + rect.width / 2 - left - 6, width - 30));
  const bottomEdge = rect.top + rect.height;

  return (
    <div className="fixed inset-0 z-[70]" aria-hidden={false}>
      {/* Cuatro paneles bloquean el resto de la página; el botón resaltado sigue clickeable. */}
      <div className="fixed inset-x-0 top-0" style={{ height: Math.max(0, rect.top) }} />
      <div className="fixed inset-x-0 bottom-0" style={{ top: bottomEdge }} />
      <div className="fixed left-0" style={{ top: rect.top, height: rect.height, width: Math.max(0, rect.left) }} />
      <div className="fixed right-0" style={{ top: rect.top, height: rect.height, left: rect.left + rect.width }} />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed animate-ring rounded-[22px] transition-all duration-300 ease-out"
        style={{
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          boxShadow: "0 0 0 4px var(--bg), 0 0 0 6px var(--accent)",
          outline: "9999px solid var(--overlay)",
        }}
      />
      <div
        key={step}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
        aria-describedby="tour-step-body"
        className="fixed flex animate-pop flex-col gap-2.5 rounded-[24px] border border-line-strong bg-raised p-6 shadow-pop"
        style={{
          width,
          left,
          ...(below ? { top: bottomEdge + GAP } : { bottom: vh - rect.top + GAP }),
        }}
      >
        <span
          aria-hidden="true"
          className={`absolute size-3 rotate-45 border-line-strong bg-raised ${
            below ? "-top-[7px] border-l border-t" : "-bottom-[7px] border-b border-r"
          }`}
          style={{ left: arrowLeft }}
        />
        <span className="text-xs font-semibold text-accent-text">
          Paso {step} de {total}
        </span>
        <h2 id="tour-step-title" className="font-display text-[22px] font-normal leading-snug">
          {current.title}
        </h2>
        <p id="tour-step-body" className="text-sm text-muted">
          {current.body}
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          {step === 1 ? (
            <Button size="sm" variant="ghost" className="-ml-2" onClick={() => finish(false)}>
              Saltar tour
            </Button>
          ) : (
            <Button size="sm" variant="ghost" className="-ml-2" onClick={() => setStep(step - 1)}>
              Atrás
            </Button>
          )}
          <span className="ml-auto flex gap-1.5" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s.target} className={`size-1.5 rounded-full ${i + 1 === step ? "bg-accent" : "bg-line-strong"}`} />
            ))}
          </span>
          <Button
            ref={primary}
            size="sm"
            variant="primary"
            onClick={() => (step === total ? finish(true) : setStep(step + 1))}
          >
            {step === total ? "Terminar" : "Siguiente"}
          </Button>
        </div>
      </div>
    </div>
  );
}
