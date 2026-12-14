/** Composición decorativa: portadas de materias y una idea central flotando. */
import type { Dictionary } from "@/i18n/dictionaries";

export function HeroArt({ t }: { t: Dictionary }) {
  return (
    <div aria-hidden="true" className="relative h-[300px] w-full max-w-[440px] select-none">
      <div data-subject="celeste" className="absolute left-0 top-10 w-[230px] -rotate-6 overflow-hidden rounded-[22px] border border-line bg-surface shadow-pop">
        <div className="relative h-24 bg-s-cover">
          <span className="absolute bottom-2 left-[18px] font-display text-[58px] italic leading-none text-s">∫</span>
        </div>
        <div className="px-4 py-3.5 font-display text-[17px]">{t.landing.heroSubjects[0]}</div>
      </div>
      <div data-subject="arena" className="absolute left-[190px] top-0 w-[230px] rotate-[4deg] overflow-hidden rounded-[22px] border border-line bg-surface shadow-pop">
        <div className="flex h-24 items-end gap-2 bg-s-cover px-[18px]">
          <span className="h-10 w-3.5 rounded-t-[3px] bg-s opacity-40" />
          <span className="h-[66px] w-3.5 rounded-t-[3px] bg-s opacity-60" />
          <span className="h-20 w-3.5 rounded-t-[3px] bg-s" />
        </div>
        <div className="px-4 py-3.5 font-display text-[17px]">{t.landing.heroSubjects[1]}</div>
      </div>
      <div className="absolute left-[90px] top-[170px] flex w-[330px] flex-col gap-2 rounded-[22px] border border-line-strong bg-raised px-5 py-[18px] shadow-pop">
        <span className="text-[11px] font-semibold text-accent-text">{t.summary.centralIdea}</span>
        <span className="font-display text-base leading-snug">
          {t.landing.heroIdea}
        </span>
      </div>
    </div>
  );
}
