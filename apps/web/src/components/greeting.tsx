"use client";

import { useEffect, useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/config";

/** Saludo según la hora local de quien mira (el servidor no sabe su zona horaria). */
export function Greeting({ firstName }: { firstName?: string }) {
  const locale = useLocale();
  const g = useT().greeting;
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setNow(new Date()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const hour = now?.getHours();
  const hello =
    hour === undefined ? g.hello : hour < 6 ? g.evening : hour < g.morningUntil ? g.morning : hour < g.afternoonUntil ? g.afternoon : g.evening;
  const date = now?.toLocaleDateString(INTL_LOCALE[locale], { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="flex flex-col gap-1.5">
      <p className="h-5 text-sm text-muted first-letter:uppercase">{date}</p>
      <h1 className="font-display text-4xl font-normal leading-[1.05] tracking-tight sm:text-[48px]">
        {hello}
        {firstName && (
          <>
            , <em className="text-accent-text">{firstName}</em>
          </>
        )}
      </h1>
    </div>
  );
}
