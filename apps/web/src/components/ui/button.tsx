import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Spinner } from "./feedback";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const base =
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent font-semibold text-accent-fg hover:bg-accent-hover",
  secondary: "border border-line bg-surface text-fg hover:border-line-strong hover:bg-hover",
  ghost: "text-muted hover:bg-hover hover:text-fg",
  danger: "bg-danger-solid font-semibold text-white hover:brightness-110",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-[15px]",
};

/** Clases de botón para usar en cualquier elemento (botón, link, label). */
export function buttonStyles({
  variant = "secondary",
  size = "md",
  full,
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; full?: boolean; className?: string } = {}) {
  return [base, variants[variant], sizes[size], full ? "w-full" : "", className ?? ""].join(" ");
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  /** Muestra un spinner, deshabilita el botón y cambia el texto si se pasa loadingText. */
  loading?: boolean;
  loadingText?: ReactNode;
  icon?: ReactNode;
};

export function Button({
  variant,
  size,
  full,
  loading,
  loadingText,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, full, className })}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  icon?: ReactNode;
};

export function ButtonLink({ variant, size, full, icon, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={buttonStyles({ variant, size, full, className })} {...props}>
      {icon}
      {children}
    </Link>
  );
}

/** Botón cuadrado solo con ícono: siempre con aria-label. */
export function IconButton({
  label,
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: ComponentProps<"button"> & { label: string; size?: ButtonSize }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-hover hover:text-fg disabled:opacity-55",
        size === "sm" ? "size-9" : "size-10",
        className ?? "",
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
