import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).meta.login };
}

export default async function LoginPage({ searchParams }: PageProps<"/[lang]/ingresar">) {
  const t = await getT();
  return (
    <AuthShell mode="login" title={t.auth.loginTitle} subtitle={t.auth.loginSubtitle}>
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginForm({ searchParams }: Pick<PageProps<"/[lang]/ingresar">, "searchParams">) {
  const [params, t] = await Promise.all([searchParams, getT()]);
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = params.error === "confirm" ? t.auth.confirmLinkInvalid : undefined;
  return <AuthForm mode="login" next={next} initialError={error} />;
}
