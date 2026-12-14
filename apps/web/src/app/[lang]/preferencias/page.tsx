import type { Metadata } from "next";
import { Suspense } from "react";
import { LanguageSwitch } from "@/components/language-switch";
import { Skeleton } from "@/components/ui/feedback";
import { GlobeIcon, SparkIcon } from "@/components/ui/icons";
import { isLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { SummaryLanguage } from "@/app/preferences-actions";
import { SummaryLanguagePicker } from "./summary-language-picker";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).meta.settings };
}

export default async function PreferencesPage() {
  const t = (await getT()).settings;
  return (
    <main className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-normal leading-[1.05] tracking-tight sm:text-[48px]">{t.title}</h1>
        <p className="max-w-xl text-[15px] text-muted">{t.subtitle}</p>
      </header>

      <div className="flex max-w-3xl flex-col gap-5">
        <Section icon={<GlobeIcon size={20} />} title={t.languageTitle} body={t.languageBody}>
          <div className="w-full sm:w-[260px]">
            <LanguageSwitch full />
          </div>
        </Section>

        <Section icon={<SparkIcon size={20} />} title={t.summaryTitle} body={t.summaryBody}>
          <Suspense fallback={<Skeleton className="h-[184px] w-full rounded-[20px]" />}>
            <SummaryLanguage />
          </Suspense>
        </Section>
      </div>
    </main>
  );
}

async function SummaryLanguage() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("summary_language").eq("id", user.id).maybeSingle();
  const raw = data?.summary_language;
  const value: SummaryLanguage = isLocale(raw) ? raw : "auto";
  return <SummaryLanguagePicker initial={value} />;
}

function Section({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-[28px] border border-line bg-surface p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
          {icon}
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[22px] leading-tight">{title}</h2>
          <p className="text-sm text-muted">{body}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
