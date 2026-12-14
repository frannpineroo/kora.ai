import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Crear cuenta · kora.ai" };

export default function SignUpPage() {
  return (
    <AuthShell mode="signup" title="Creá tu cuenta" subtitle="Gratis. En un minuto estás subiendo tu primer PDF.">
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
