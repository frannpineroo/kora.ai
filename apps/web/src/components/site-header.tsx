import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@kora/shared";
import { signOut } from "@/app/auth-actions";
import { createClient } from "@/lib/supabase/server";

export function SiteHeader() {
  return (
    <header className="border-b border-black/10 dark:border-white/15">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 py-3">
        <Link href="/" className="font-semibold tracking-tight">
          {APP_NAME}
        </Link>
        <Suspense fallback={<span className="text-sm text-zinc-400">…</span>}>
          <UserNav />
        </Suspense>
      </div>
    </header>
  );
}

async function UserNav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <nav className="flex items-center gap-4 text-sm">
        <Link href="/ingresar">Ingresar</Link>
        <Link href="/registro" className="rounded-lg bg-zinc-900 px-3 py-1.5 text-white dark:bg-white dark:text-zinc-900">
          Crear cuenta
        </Link>
      </nav>
    );
  }

  const name = (user.user_metadata?.full_name as string | undefined) || user.email;
  return (
    <nav className="flex items-center gap-4 text-sm">
      <Link href="/materias">Mis materias</Link>
      <span className="hidden text-zinc-500 sm:inline">{name}</span>
      <form action={signOut}>
        <button type="submit" className="text-zinc-500 underline">
          Salir
        </button>
      </form>
    </nav>
  );
}
