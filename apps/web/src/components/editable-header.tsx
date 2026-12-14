"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/materias/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { ActionsMenu } from "@/components/ui/menu";
import { useT } from "@/i18n/client";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Título de una materia o tema con menú "⋯" para renombrar y borrar. */
export function EditableHeader({
  id,
  field,
  value,
  labels,
  rename,
  remove,
  deleteWarning,
}: {
  id: string;
  field: "name" | "title";
  value: string;
  /** Textos del menú según sea materia o tema ("Borrar materia" / "Delete topic"). */
  labels: { rename: string; renameTitle: string; delete: string };
  rename: Action;
  remove: Action;
  deleteWarning: string;
}) {
  const t = useT();
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [renameState, renameAction, renaming] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await rename(prev, fd);
    if (result.ok) setMode("view");
    return result;
  }, {});
  const [deleteState, deleteAction, deleting] = useActionState(remove, {});

  return (
    <div className="flex items-start gap-3">
      <h1 className="min-w-0 flex-1 break-words font-display text-4xl font-normal leading-[1.08] tracking-tight sm:text-[44px]">
        {value}
      </h1>
      <ActionsMenu
        label={t.common.optionsFor(value)}
        items={[
          { label: labels.rename, icon: <PencilIcon size={16} />, onSelect: () => setMode("edit") },
          { label: labels.delete, icon: <TrashIcon size={16} />, danger: true, onSelect: () => setMode("delete") },
        ]}
      />

      <Dialog open={mode === "edit"} onClose={() => setMode("view")} title={labels.renameTitle}>
        <form action={renameAction} className="flex flex-col gap-5">
          <input type="hidden" name="id" value={id} />
          <Field label={t.subject.nameLabel} error={renameState.error}>
            <Input name={field} defaultValue={value} required autoFocus maxLength={120} aria-invalid={!!renameState.error} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={renaming} loadingText={t.common.saving}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={mode === "delete"} onClose={() => setMode("view")} title={t.common.deleteTitle(value)} description={deleteWarning}>
        <form action={deleteAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} />
          {deleteState.error && <p role="alert" className="text-sm text-danger-text">{deleteState.error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="danger" loading={deleting} loadingText={t.common.deleting}>
              {t.common.confirmDelete}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
