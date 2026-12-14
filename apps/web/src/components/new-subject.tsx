"use client";

import { createSubject } from "@/app/materias/actions";
import { CreateDialog } from "@/components/create-dialog";
import { PlusIcon } from "@/components/ui/icons";

const common = {
  action: createSubject,
  name: "name",
  label: "Nombre de la materia",
  placeholder: "Ej.: Análisis Matemático I",
  title: "Nueva materia",
  description: "Después vas a poder armar temas adentro y subir tus PDFs.",
  triggerLabel: "Nueva materia",
  submitLabel: "Crear materia",
};

/** Botón principal "Nueva materia" (el que señala el tour). */
export function NewSubjectButton({ label = "Nueva materia" }: { label?: string }) {
  return <CreateDialog {...common} triggerLabel={label} tour="new-subject" />;
}

/** Tarjeta punteada al final de la grilla de materias. */
export function NewSubjectTile() {
  return (
    <CreateDialog
      {...common}
      trigger={(open) => (
        <button
          type="button"
          onClick={open}
          className="group flex h-full min-h-[248px] w-full flex-col items-center justify-center gap-3 rounded-[24px] border-[1.5px] border-dashed border-line-strong p-6 text-center transition-colors hover:border-accent hover:bg-surface"
        >
          <span className="flex size-[52px] items-center justify-center rounded-full border border-line bg-surface text-accent-text transition-colors group-hover:border-accent">
            <PlusIcon size={22} />
          </span>
          <span className="font-display text-[19px]">Nueva materia</span>
          <span className="max-w-[200px] text-[13px] text-muted">Cada una con su color, sus temas y sus apuntes</span>
        </button>
      )}
    />
  );
}
