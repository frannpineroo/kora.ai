import type { ReactNode } from "react";
import { AlertIcon } from "./icons";

export function Spinner({ className = "size-4" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80 ${className}`}
    />
  );
}

/** Bloque gris animado con la forma del contenido que está por cargar. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer rounded-lg bg-[linear-gradient(90deg,var(--subtle)_0,var(--hover)_50%,var(--subtle)_100%)] bg-[length:800px_100%] ${className}`}
    />
  );
}

type Tone = "danger" | "warn" | "info";
const alertTone: Record<Tone, string> = {
  danger: "border-danger/35 bg-danger-soft text-fg [&_svg]:text-danger",
  warn: "border-warn-line bg-warn-soft text-warn-text",
  info: "border-line bg-subtle text-fg [&_svg]:text-muted",
};

export function Alert({
  tone = "danger",
  title,
  children,
  action,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex gap-3 rounded-xl border px-4 py-3.5 text-sm ${alertTone[tone]}`}>
      <AlertIcon size={20} className="mt-px shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "text-muted" : ""}>{children}</div>}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
      <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">{icon}</div>
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {children && <p className="max-w-md text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

type BadgeTone = "neutral" | "info" | "success" | "danger";
const badgeTone: Record<BadgeTone, string> = {
  neutral: "bg-hover text-muted",
  info: "bg-info-soft text-info-text",
  success: "bg-accent-soft text-accent-text",
  danger: "bg-danger-soft text-danger-text",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium ${badgeTone[tone]}`}>
      {children}
    </span>
  );
}
