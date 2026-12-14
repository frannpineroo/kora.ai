import { Skeleton } from "@/components/ui/feedback";

export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-[220px] rounded-[28px]" />
      <Skeleton className="h-[76px] rounded-[22px]" />
      <Skeleton className="h-[76px] rounded-[22px]" />
    </div>
  );
}
