import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getLocaleOpenGraphLanguage } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/request-locale";
import { documentTitle } from "@/lib/seo";
import { getToolTranslation } from "@/lib/tool-i18n";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const t = getToolTranslation(locale);

  return {
    title: { absolute: documentTitle(t.notFoundTitle) },
     description: t.notFoundDescription,
     openGraph: {
       title: t.notFoundTitle,
       description: t.notFoundDescription,
       locale: getLocaleOpenGraphLanguage(locale),
     },
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
        noimageindex: true,
      },
    },
  };
}

/**
 * Localized 404 surface inside the app shell — without it, unknown paths
 * fall through to Next's default English error page.
 */
export default async function NotFound() {
  const locale = await getRequestLocale();
  const t = getToolTranslation(locale);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="app-recovery flex flex-1 flex-col items-center justify-center px-4 py-10 outline-none"
    >
      <Card className="w-full max-w-md items-start gap-3 p-5 [overflow-wrap:anywhere] sm:p-6">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-inset ring-primary/20">
          <Compass aria-hidden="true" className="size-4" />
        </span>
        <p className="font-mono text-xs font-medium text-muted-foreground">404</p>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          {t.notFoundTitle}
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          {t.notFoundDescription}
        </p>
        <Button asChild className="mt-2 h-auto min-h-9 max-w-full whitespace-normal pointer-coarse:min-h-11">
          <Link href="/">
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            {t.notFoundBackHome}
          </Link>
        </Button>
      </Card>
    </main>
  );
}
