import { ButtonLink } from "@/components/ui/button";
import { Logo } from "./logo";

/** Barra superior para quien no inició sesión (portada pública). */
export function GuestHeader() {
  return (
    <header className="mx-auto flex h-20 w-full max-w-[1240px] items-center gap-4 px-5 sm:px-10">
      <Logo />
      <nav aria-label="Cuenta" className="ml-auto flex items-center gap-2">
        <ButtonLink href="/ingresar" variant="ghost" size="sm">
          Ingresar
        </ButtonLink>
        <ButtonLink href="/registro" variant="primary" size="sm">
          Crear cuenta
        </ButtonLink>
      </nav>
    </header>
  );
}
