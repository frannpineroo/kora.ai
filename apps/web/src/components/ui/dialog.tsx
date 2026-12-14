"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { CloseIcon } from "./icons";

/** Ventana modal accesible sobre <dialog>: foco atrapado, Escape y clic afuera cierran. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="dialog-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[28px] border border-line-strong bg-raised p-0 text-fg shadow-pop open:animate-pop"
    >
      {open && (
        <div className="flex flex-col gap-5 p-7">
          <div className="flex items-start gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <h2 id="dialog-title" className="font-display text-2xl font-normal leading-tight">
                {title}
              </h2>
              {description && <p className="text-sm text-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="-mr-2 -mt-1 inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg"
            >
              <CloseIcon />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
