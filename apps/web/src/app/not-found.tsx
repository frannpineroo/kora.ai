import { ButtonLink } from "@/components/ui/button";
import { CompassIcon } from "@/components/ui/icons";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <CompassIcon size={28} />
      </span>
      <h1 className="font-display text-[32px] font-normal leading-tight tracking-tight">No encontramos esta página</h1>
      <p className="text-muted">Puede que la hayas borrado o que el link esté mal escrito.</p>
      <ButtonLink href="/" variant="primary" className="mt-2">
        Volver al inicio
      </ButtonLink>
    </main>
  );
}
