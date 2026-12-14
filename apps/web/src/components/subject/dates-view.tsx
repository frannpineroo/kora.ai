import { NotesIllustration } from "@/components/illustrations";
import { EmptyState } from "@/components/ui/feedback";
import { BookIcon, CalendarIcon, ExternalIcon, LinkIcon, PlayIcon } from "@/components/ui/icons";
import { INTL_LOCALE } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import { daysUntil, hostOf, isVideoUrl, parseRefs } from "@/lib/study";
import { SourceChip } from "./source-chip";
import type { SourceRow, SubjectItem } from "./types";

const CARD = "flex min-w-0 flex-col gap-1 rounded-[24px] border border-line bg-surface px-6 py-5";

/** Fechas importantes, enlaces (los de las fuentes y los que sumó el alumno) y datos de la cursada. */
export async function DatesView({ items, sources }: { items: SubjectItem[]; sources: SourceRow[] }) {
  const [dict, locale] = await Promise.all([getT(), getLocale()]);
  const t = dict.dates;
  const day = new Intl.DateTimeFormat(INTL_LOCALE[locale], { day: "2-digit", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "short", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "long", timeZone: "UTC" });

  const dated = items
    .filter((i) => i.kind === "date" && i.due_on)
    .sort((a, b) => a.due_on!.localeCompare(b.due_on!));
  const undated = items.filter((i) => i.kind === "date" && !i.due_on);
  const links = items.filter((i) => i.kind === "link" && i.url);
  const ownLinks = sources.filter((s) => s.external_url);
  const facts = items.filter((i) => i.kind === "fact");

  if (!dated.length && !undated.length && !links.length && !ownLinks.length && !facts.length) {
    return (
      <EmptyState illustration={<NotesIllustration />} title={t.emptyTitle}>
        {t.emptyBody}
      </EmptyState>
    );
  }

  const heading = (Icon: typeof CalendarIcon, title: string) => (
    <h2 className="mb-2 flex items-center gap-2.5 font-display text-[22px]">
      <Icon size={19} className="text-s" />
      {title}
    </h2>
  );

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <section className={CARD} aria-label={t.datesTitle}>
        {heading(CalendarIcon, t.datesTitle)}
        {dated.length + undated.length === 0 ? (
          <p className="py-2 text-sm text-muted">{t.noDates}</p>
        ) : (
          <ol className="flex flex-col">
            {dated.map((d) => {
              const date = new Date(`${d.due_on}T00:00:00Z`);
              const days = daysUntil(d.due_on!);
              const ref = parseRefs(d.refs)[0];
              return (
                <li key={d.id} className={`flex items-center gap-4 border-t border-line py-3.5 ${days < 0 ? "opacity-55" : ""}`}>
                  <span className="flex h-[58px] w-[54px] shrink-0 flex-col items-center justify-center rounded-2xl bg-hover">
                    <span className="font-display text-[22px] leading-none">{day.format(date)}</span>
                    <span className="text-[11.5px] uppercase tracking-wide text-muted">{month.format(date).replace(".", "")}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-medium">{d.title}</span>
                    <span className="text-[13px] text-muted">
                      {[weekday.format(date), d.body, days >= 0 ? t.inDays(days) : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {ref && (
                    <span className="hidden shrink-0 2xl:block">
                      <SourceChip sourceRef={ref} sources={sources} t={dict} />
                    </span>
                  )}
                </li>
              );
            })}
            {undated.map((d) => (
              <li key={d.id} className="flex items-center gap-4 border-t border-line py-3.5">
                <span className="flex h-[58px] w-[54px] shrink-0 items-center justify-center rounded-2xl border border-dashed border-line-strong text-muted">
                  <CalendarIcon size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{d.title}</span>
                  <span className="text-[13px] text-muted">{[t.noExactDate, d.body].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="flex min-w-0 flex-col gap-5">
        {(links.length > 0 || ownLinks.length > 0) && (
          <section className={CARD} aria-label={t.linksTitle}>
            {heading(LinkIcon, t.linksTitle)}
            <ul className="flex flex-col">
              {[
                ...ownLinks.map((s) => ({ id: s.id, title: s.title, url: s.external_url!, from: t.addedByYou })),
                ...links.map((l) => {
                  const ref = parseRefs(l.refs)[0];
                  const source = ref && sources.find((s) => s.id === ref.material_id);
                  return {
                    id: l.id,
                    title: l.title,
                    url: l.url!,
                    from: source ? (ref.from ? `${source.title} · ${dict.study.pages(String(ref.from))}` : source.title) : "",
                  };
                }),
              ].map((l) => {
                const Icon = isVideoUrl(l.url) ? PlayIcon : LinkIcon;
                return (
                  <li key={l.id}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3.5 border-t border-line py-3"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-s-cover text-s">
                        <Icon size={18} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[14.5px] font-medium group-hover:underline">{l.title}</span>
                        <span className="truncate text-[13px] text-muted">{[hostOf(l.url) === l.title ? "" : hostOf(l.url), l.from].filter(Boolean).join(" · ")}</span>
                      </span>
                      <ExternalIcon size={16} className="shrink-0 text-muted" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {facts.length > 0 && (
          <section className={CARD} aria-label={t.factsTitle}>
            {heading(BookIcon, t.factsTitle)}
            <dl className="flex flex-col">
              {facts.map((f) => (
                <div key={f.id} className="flex flex-col gap-0.5 border-t border-line py-3">
                  <dt className="text-[12.5px] text-muted">{f.title}</dt>
                  <dd className="whitespace-pre-line text-[14.5px] leading-relaxed">{f.body}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}
