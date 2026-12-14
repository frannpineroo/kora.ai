import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export const inputStyles =
  "h-11 w-full rounded-[10px] border border-line bg-surface px-3.5 text-[15px] text-fg placeholder:text-faint outline-none transition-[border-color,box-shadow] hover:border-line-strong focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] aria-[invalid=true]:border-danger disabled:opacity-60";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputStyles} ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${inputStyles} appearance-none pr-10 ${className}`} {...props}>
      {children}
    </select>
  );
}

/** Etiqueta + control + ayuda o error, siempre con la misma disposición. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
      {error ? (
        <span className="font-normal text-danger-text">{error}</span>
      ) : hint ? (
        <span className="font-normal text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-danger-text">
      {children}
    </p>
  );
}
