import { Skeleton } from "@/components/ui/feedback";

export function ChatSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col lg:h-dvh" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <div className="flex flex-col gap-2.5 border-b border-line px-5 py-5 sm:px-10 lg:px-12">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-8 w-80 max-w-full" />
      </div>
      <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col gap-8 px-5 py-9 sm:px-10">
        <Skeleton className="h-14 w-2/3 self-end rounded-[22px]" />
        <Skeleton className="h-6 w-5/6" />
        <Skeleton className="h-24 w-full rounded-[18px]" />
      </div>
      <div className="mx-auto w-full max-w-[780px] px-5 pb-7 sm:px-10">
        <Skeleton className="h-16 rounded-[28px]" />
      </div>
    </div>
  );
}
