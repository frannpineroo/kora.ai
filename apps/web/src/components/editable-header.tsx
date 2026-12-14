"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/materias/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { ActionsMenu } from "@/components/ui/menu";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Título de una materia o tema con menú "⋯" para renombrar y borrar. */
export function EditableHeader({
  id,
  field,
  value,
  noun,
  rename,
  remove,
  deleteWarning,
}: {
  id: string;
  field: "name" | "title";
  value: string;
  /** "materia" o "tema", para los textos. */
  noun: string;
  rename: Action;
  remove: Action;
  deleteWarning: string;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [renameState, renameAction, renaming] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await rename(prev, fd);
    if (result.ok) setMode("view");
    return result;
  }, {});
  const [deleteState, deleteAction, deleting] = useActionState(remove, {});

  return (
    <div className="flex items-start gap-3">
      <h1 className="min-w-0 flex-1 break-words font-display text-3xl font-semibold tracking-tight sm:text-[34px] sm:leading-tight">
        {value}
      </h1>
      <ActionsMenu
        label={`Opciones de “${value}”`}
        items={[
          { label: "Renombrar", icon: <PencilIcon size={16} />, onSelect: () => setMode("edit") },
          { label: `Borrar ${noun}`, icon: <TrashIcon size={16} />, danger: true, onSelect: () => setMode("delete") },
        ]}
      />

      <Dialog open={mode === "edit"} onClose={() => setMode("view")} title={`Renombrar ${noun}`}>
        <form action={renameAction} className="flex flex-col gap-5">
          <input type="hidden" name="id" value={id} />
          <Field label="Nombre" error={renameState.error}>
            <Input name={field} defaultValue={value} required autoFocus maxLength={120} aria-invalid={!!renameState.error} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={renaming} loadingText="Guardando…">
              Guardar
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={mode === "delete"} onClose={() => setMode("view")} title={`¿Borrar “${value}”?`} description={deleteWarning}>
        <form action={deleteAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} />
          {deleteState.error && <p role="alert" className="text-sm text-danger-text">{deleteState.error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" loading={deleting} loadingText="Borrando…">
              Sí, borrar
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
