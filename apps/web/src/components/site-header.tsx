import Link from "next/link";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { NavLinks, UserMenu } from "./site-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center gap-4 px-5 sm:gap-8 sm:px-8">
        <Logo />
        <Suspense fallback={<Skeleton className="ml-auto h-9 w-40" />}>
          <UserNav />
        </Suspense>
      </div>
    </header>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-md font-display text-xl font-bold tracking-tight text-fg">
      <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-accent" />
      kora<span className="-ml-2 font-medium text-faint">.ai</span>
    </Link>
  );
}

async function UserNav() {
  const { user } = await getSessionUser();

  if (!user) {
    return (
      <nav aria-label="Cuenta" className="ml-auto flex items-center gap-2">
        <ButtonLink href="/ingresar" variant="ghost" size="sm">
          Ingresar
        </ButtonLink>
        <ButtonLink href="/registro" variant="primary" size="sm">
          Crear cuenta
        </ButtonLink>
      </nav>
    );
  }

  return (
    <>
      <NavLinks />
      <div className="ml-auto">
        <UserMenu name={user.name ?? ""} email={user.email ?? ""} />
      </div>
    </>
  );
}
