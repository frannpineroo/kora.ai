"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { FormState } from "@/app/materias/actions";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { PlusIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Botón que abre una ventana con un campo para crear una materia o un tema. */
export function CreateDialog({
  action,
  name,
  label,
  placeholder,
  title,
  description,
  triggerLabel,
  submitLabel,
  hidden,
  variant = "primary",
  tour,
  trigger,
  subject,
}: {
  action: Action;
  name: string;
  label: string;
  placeholder: string;
  title: string;
  description?: string;
  triggerLabel: string;
  submitLabel: string;
  hidden?: Record<string, string>;
  variant?: ButtonVariant;
  /** Marca para que el tour de bienvenida pueda señalar este botón. */
  tour?: string;
  /** Botón propio en lugar del estándar (por ejemplo, en la barra lateral). */
  trigger?: (open: () => void) => ReactNode;
  /** Clases extra para el estilo del modal (por ejemplo, el color de la materia). */
  subject?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <>
      {trigger ? (
        trigger(() => setOpen(true))
      ) : (
        <Button variant={variant} icon={<PlusIcon />} onClick={() => setOpen(true)} data-tour={tour} data-subject={subject}>
          {triggerLabel}
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description={description}>
        <form action={formAction} className="flex flex-col gap-5">
          {Object.entries(hidden ?? {}).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <Field label={label} error={state.error}>
            <Input
              name={name}
              required
              autoFocus
              autoComplete="off"
              maxLength={120}
              placeholder={placeholder}
              aria-invalid={!!state.error}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={pending} loadingText={t.common.creating}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
