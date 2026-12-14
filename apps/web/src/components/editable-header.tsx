"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/materias/actions";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Título de una materia o tema con botones para renombrar y borrar. */
export function EditableHeader({
  id,
  field,
  value,
  rename,
  remove,
  deleteWarning,
}: {
  id: string;
  field: "name" | "title";
  value: string;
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

  const small =
    "rounded-lg border border-black/10 px-3 py-1.5 text-sm hover:bg-black/[.04] disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/[.06]";

  if (mode === "edit") {
    return (
      <form action={renameAction} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <input
          name={field}
          defaultValue={value}
          required
          autoFocus
          className="w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 text-2xl font-semibold tracking-tight outline-none focus:border-black/40 dark:border-white/20 dark:focus:border-white/50"
        />
        <div className="flex gap-2">
          <button type="submit" disabled={renaming} className={small}>
            {renaming ? "Guardando…" : "Guardar"}
          </button>
          <button type="button" onClick={() => setMode("view")} className={small}>
            Cancelar
          </button>
        </div>
        {renameState.error && <p className="text-sm text-red-600">{renameState.error}</p>}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{value}</h1>
        {mode === "view" && (
          <div className="flex shrink-0 gap-2 pt-1">
            <button type="button" onClick={() => setMode("edit")} className={small}>
              Editar
            </button>
            <button type="button" onClick={() => setMode("delete")} className={small}>
              Borrar
            </button>
          </div>
        )}
      </div>
      {mode === "delete" && (
        <form
          action={deleteAction}
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm dark:border-red-900 dark:bg-red-950/40"
        >
          <input type="hidden" name="id" value={id} />
          <p>{deleteWarning}</p>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={deleting}
              className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white disabled:opacity-60"
            >
              {deleting ? "Borrando…" : "Sí, borrar"}
            </button>
            <button type="button" onClick={() => setMode("view")} className={small}>
              Cancelar
            </button>
          </div>
          {deleteState.error && <p className="text-red-600">{deleteState.error}</p>}
        </form>
      )}
    </div>
  );
}
