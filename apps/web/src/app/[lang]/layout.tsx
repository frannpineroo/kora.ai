import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { I18nProvider } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import "../globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

/** Se prerenderiza una versión de cada página por idioma; el proxy elige cuál servir. */
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.meta.title, description: t.meta.description };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#111214" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5f9" },
  ],
};

/** Aplica el tema elegido (claro u oscuro) antes de pintar, para que no parpadee. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("kora-tema");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <html lang={locale} suppressHydrationWarning className={`${inter.variable} ${fraunces.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <a
          href="#contenido"
          className="sr-only z-[80] rounded-full bg-accent px-4 py-2 font-semibold text-accent-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
        >
          {t.common.skipToContent}
        </a>
        <I18nProvider locale={locale}>
          <div className="flex min-h-dvh flex-col lg:flex-row">
            <Suspense fallback={null}>
              <AppSidebar />
            </Suspense>
            <div id="contenido" className="flex min-w-0 flex-1 flex-col">
              {children}
            </div>
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
