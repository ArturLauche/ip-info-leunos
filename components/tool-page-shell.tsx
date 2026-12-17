import { Search, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslation, type Locale } from "@/lib/i18n";
import { getPrivacyContent } from "@/lib/privacy";
import { getToolTranslation } from "@/lib/tool-i18n";
import { getTermsContent } from "@/lib/terms";
import { canonicalUrl } from "@/lib/site-config";
import { buildPageBreadcrumbs } from "@/lib/structured-data";
import {
  getNavLabel,
  navGroups,
  type ToolKey,
} from "@/components/shell/nav-config";
import { Button } from "@/components/ui/button";
import { PageStructuredData } from "@/components/page-structured-data";
import { ToolStructuredData } from "@/components/tool-structured-data";

interface ToolPageShellProps {
  locale: Locale;
  active?: ToolKey;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Canonical path when it differs from the active nav item, e.g. /asn/AS13335. */
  structuredPath?: string;
  /** Concise label for the last breadcrumb item; defaults to the page title. */
  breadcrumbLabel?: string;
  /** Disable structured data when the route canonicalizes to another path. */
  structuredData?: boolean;
  /** Document title for structured data when it differs from the visible H1. */
  seoTitle?: string;
}

export function ToolPageShell({
  locale,
  active,
  icon: Icon,
  title,
  subtitle,
  children,
  structuredPath,
  breadcrumbLabel,
  structuredData = true,
  seoTitle,
}: ToolPageShellProps) {
  const toolT = getToolTranslation(locale);
  const coreT = getTranslation(locale);
  const activeItem = navGroups
    .flatMap((entry) => entry.items)
    .find((item) => item.key === active);
  const canonicalPath = structuredData
    ? structuredPath ?? activeItem?.href
    : undefined;
  const breadcrumbs = canonicalPath
    ? buildPageBreadcrumbs({
        path: canonicalPath,
        title: breadcrumbLabel ?? title,
        homeTitle: coreT.homeTitle,
        parent:
          activeItem && canonicalPath !== activeItem.href
            ? {
                name: getNavLabel(activeItem.key, { core: coreT, tool: toolT }),
                path: activeItem.href,
              }
            : undefined,
      })
    : [];
  const appId =
    active && canonicalPath
      ? `${canonicalUrl(canonicalPath)}#web-application`
      : undefined;
  const privacyLabel = getPrivacyContent(locale).navLabel;
  const termsLabel = getTermsContent(locale).navLabel;

  const width = active ? "max-w-6xl" : "max-w-3xl";

  return (
    <>
      {canonicalPath && (
        <PageStructuredData
          path={canonicalPath}
          name={seoTitle ?? title}
          description={subtitle}
          locale={locale}
          breadcrumbs={breadcrumbs}
          appId={appId}
        />
      )}
      {active && canonicalPath && (
        <ToolStructuredData
          tool={active}
          path={canonicalPath}
          locale={locale}
          name={title}
          description={subtitle}
        />
      )}
      <header className="app-page-header">
        <div className={`app-page-header-inner mx-auto flex w-full ${width} flex-wrap items-center justify-between gap-3 px-4 pt-6 sm:px-6 sm:pt-8 lg:px-10`}>
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="flex items-center gap-2.5 text-[1.375rem] leading-tight font-semibold tracking-tight text-foreground sm:text-[1.625rem]">
              {active !== "home" && (
                <Icon aria-hidden className="app-page-icon size-5 shrink-0 text-muted-foreground" />
              )}
              <span className="min-w-0">{active === "home" ? toolT.navMyIp : title}</span>
            </h1>
            <p className="app-page-subtitle mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {subtitle}
            </p>
          </div>
          {active === "home" && (
            <Button variant="outline" asChild className="hidden sm:inline-flex">
              <Link href="/check">
                <Search aria-hidden />
                {coreT.checkTitle}
              </Link>
            </Button>
          )}
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={`app-page-main mx-auto w-full ${width} flex-1 px-4 pt-5 pb-8 outline-none sm:px-6 sm:pt-6 lg:px-10`}
      >
        {children}
      </main>

      <footer
        className="app-page-footer border-t border-border/60"
      >
        <div className={`app-page-footer-inner mx-auto flex w-full ${width} flex-wrap items-center justify-end gap-2 px-4 py-2 sm:px-6 lg:px-10`}>
          <Link
            href="/privacy-policy"
            className="inline-flex items-center rounded-md px-2 py-2 text-xs text-muted-foreground pointer-coarse:min-h-[44px] outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            {privacyLabel}
          </Link>
          <Link
            href="/terms-of-use"
            className="inline-flex items-center rounded-md px-2 py-2 text-xs text-muted-foreground pointer-coarse:min-h-[44px] outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            {termsLabel}
          </Link>
        </div>
      </footer>
    </>
  );
}
