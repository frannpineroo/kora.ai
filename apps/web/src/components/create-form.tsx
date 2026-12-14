"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/materias/actions";

/** Formulario de una línea: un campo de texto y un botón. */
export function CreateForm({
  action,
  name,
  placeholder,
  submitLabel,
  hidden,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  name: string;
  placeholder: string;
  submitLabel: string;
  hidden?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="flex gap-2">
        <input
          name={name}
          required
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-lg border border-black/15 bg-transparent px-3 py-2 outline-none focus:border-black/40 dark:border-white/20 dark:focus:border-white/50"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
        >
          {pending ? "Creando…" : submitLabel}
        </button>
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
