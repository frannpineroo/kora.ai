import Link from "next/link";

export function SubjectCard({
  id,
  name,
  color,
  topics,
  materials,
}: {
  id: string;
  name: string;
  color: string;
  topics: number;
  materials: number;
}) {
  return (
    <Link
      href={`/materias/${id}`}
      className="flex h-full flex-col gap-4 rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-line-strong hover:bg-subtle"
    >
      <span aria-hidden="true" className="h-1 w-8 rounded-full" style={{ background: color }} />
      <span className="font-semibold leading-snug">{name}</span>
      <span className="mt-auto text-[13px] text-muted">
        {topics === 1 ? "1 tema" : `${topics} temas`} · {materials === 1 ? "1 PDF" : `${materials} PDFs`}
      </span>
    </Link>
  );
}
