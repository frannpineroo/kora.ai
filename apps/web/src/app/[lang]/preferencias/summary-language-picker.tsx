"use client";

import { useState, useTransition } from "react";
import { setSummaryLanguage, type SummaryLanguage } from "@/app/preferences-actions";
import { Alert } from "@/components/ui/feedback";
import { CheckIcon } from "@/components/ui/icons";
import { useT } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";

/** Opciones en tarjetas: "El mismo del material", "English", "Español". Se guarda al tocar. */
export function SummaryLanguagePicker({ initial }: { initial: SummaryLanguage }) {
  const t = useT().settings;
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const options: { value: SummaryLanguage; label: string; hint: string }[] = [
    { value: "auto", label: t.summaryAuto, hint: t.summaryAutoHint },
    ...LOCALES.map((l) => ({ value: l, label: t.languageNames[l], hint: t.summaryFixedHint(t.languageNames[l]) })),
  ];

  function choose(next: SummaryLanguage) {
    if (next === value) return;
    const previous = value;
    setValue(next);
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await setSummaryLanguage(next);
      if (res.error) {
        setValue(previous);
        setError(res.error);
      } else {
        setSaved(true);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label={t.summaryTitle} aria-busy={pending} className="flex flex-col gap-2">
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => choose(o.value)}
              className={`flex items-center gap-4 rounded-[20px] border px-5 py-4 text-left transition-colors ${
                checked ? "border-accent bg-accent-soft" : "border-line bg-bg hover:border-line-strong"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                  checked ? "border-accent bg-accent text-accent-fg" : "border-line-strong"
                }`}
              >
                {checked && <CheckIcon size={11} />}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">
                  {o.label}
                </span>
                <span className="text-[13px] text-muted">{o.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p role="status" className="h-5 text-[13px] text-muted">
        {saved && !pending ? t.saved : ""}
      </p>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
