import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="kora, ir al inicio"
      className={`inline-flex items-baseline gap-1.5 rounded-md font-display text-[26px] font-medium leading-none tracking-tight text-fg ${className}`}
    >
      kora
      <span aria-hidden="true" className="size-[7px] rounded-full bg-accent" />
    </Link>
  );
}
