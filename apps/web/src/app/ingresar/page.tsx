import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Ingresar · kora.ai" };

export default function LoginPage({ searchParams }: PageProps<"/ingresar">) {
  return (
    <AuthShell mode="login" title="Ingresá a kora" subtitle="Seguí estudiando donde lo dejaste.">
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginForm({ searchParams }: Pick<PageProps<"/ingresar">, "searchParams">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error =
    params.error === "confirm"
      ? "El link de confirmación no es válido o ya venció. Ingresá o registrate de nuevo."
      : undefined;
  return <AuthForm mode="login" next={next} initialError={error} />;
}
