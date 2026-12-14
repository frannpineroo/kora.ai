import type { ReactNode } from "react";

/** Marco común de ingresar y registro: tarjeta centrada con título. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-12 sm:py-16">
      <div className="flex w-full max-w-[420px] flex-col gap-7 rounded-[20px] border border-line bg-surface p-6 shadow-pop sm:p-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
