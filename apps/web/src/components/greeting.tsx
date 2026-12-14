"use client";

import { useEffect, useState } from "react";

/** Saludo según la hora local de quien mira (el servidor no sabe su zona horaria). */
export function Greeting({ firstName }: { firstName?: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setNow(new Date()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const hour = now?.getHours();
  const hello =
    hour === undefined ? "Hola" : hour < 6 ? "Buenas noches" : hour < 13 ? "Buenos días" : hour < 20 ? "Buenas tardes" : "Buenas noches";
  const date = now?.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });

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
