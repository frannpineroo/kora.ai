"use client";

import { createSubject } from "@/app/materias/actions";
import { CreateDialog } from "@/components/create-dialog";
import { PlusIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";

function useCommon() {
  const n = useT().newSubject;
  return {
    action: createSubject,
    name: "name",
    label: n.label,
    placeholder: n.placeholder,
    title: n.title,
    description: n.description,
    triggerLabel: n.trigger,
    submitLabel: n.submit,
  };
}

/** Botón principal "Nueva materia" (el que señala el tour). */
export function NewSubjectButton({ label }: { label?: string }) {
  const common = useCommon();
  return <CreateDialog {...common} triggerLabel={label ?? common.triggerLabel} tour="new-subject" />;
}

/** Tarjeta punteada al final de la grilla de materias. */
export function NewSubjectTile() {
  const common = useCommon();
  const n = useT().newSubject;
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
          <span className="font-display text-[19px]">{n.trigger}</span>
          <span className="max-w-[200px] text-[13px] text-muted">{n.tileHint}</span>
        </button>
      )}
    />
  );
}
