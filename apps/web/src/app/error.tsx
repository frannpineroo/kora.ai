"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { AlertIcon } from "@/components/ui/icons";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertIcon size={28} />
      </span>
      <h1 className="font-display text-[32px] font-normal leading-tight tracking-tight">Algo salió mal</h1>
      <p className="text-muted">No pudimos cargar esta parte. Probá de nuevo; si sigue fallando, revisá tu conexión.</p>
      <div className="mt-2 flex gap-2">
        <ButtonLink href="/" variant="secondary">
          Ir al inicio
        </ButtonLink>
        <Button variant="primary" onClick={() => retry()}>
          Reintentar
        </Button>
      </div>
    </main>
  );
}
