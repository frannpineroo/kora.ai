import { ButtonLink } from "@/components/ui/button";
import { CompassIcon } from "@/components/ui/icons";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const t = (await getT()).notFound;
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <CompassIcon size={28} />
      </span>
      <h1 className="font-display text-[32px] font-normal leading-tight tracking-tight">{t.title}</h1>
      <p className="text-muted">{t.body}</p>
      <ButtonLink href="/" variant="primary" className="mt-2">
        {t.back}
      </ButtonLink>
    </main>
  );
}
