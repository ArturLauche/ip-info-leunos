"use client";

import Link from "next/link";
import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useI18n } from "@/components/i18n-provider";
import { LanguageSelector } from "@/components/language-selector";
import { ModeToggle } from "@/components/mode-toggle";
import { useShellOverlay } from "@/hooks/use-shell-overlay";
import { getLocaleDirection } from "@/lib/locale-config";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import { useAndroidMenu } from "./android-menu";
import { BrandMark } from "./brand-mark";
import { CommandTrigger } from "./command-menu";
import { NavLinks } from "./nav-links";
import type { ToolKey } from "./nav-config";

interface MobileNavProps {
  active?: ToolKey;
}

/**
 * Sticky top bar with a slide-out navigation sheet for small screens. The
 * sheet footer carries the language control, keeping the bar to brand, search
 * and theme.
 */
export function MobileNav({ active }: MobileNavProps) {
  const [open, setOpen] = useShellOverlay("navigation");
  const appMenu = useAndroidMenu();
  const { locale, tool: toolT } = useI18n();

  const themeLabels = {
    toggle: toolT.themeToggle,
    light: toolT.themeLight,
    dark: toolT.themeDark,
    system: toolT.themeSystem,
  };

  return (
    <nav aria-label={toolT.sidebarLabel} className="app-mobile-nav sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background px-4 lg:hidden">
      <Link
        href="/"
        prefetch={false}
        aria-label={siteConfig.name}
        className="flex min-h-[44px] min-w-0 min-[241px]:min-w-[44px] items-center gap-2.5 rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <BrandMark className="app-brand-mark size-8" />
        <span className="app-brand-wordmark truncate text-sm font-semibold tracking-tight text-foreground">
          {siteConfig.name}
        </span>
      </Link>

      <div className="flex items-center gap-0.5">
        <CommandTrigger variant="icon" />
        <ModeToggle labels={themeLabels} />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={toolT.navMenu}
            >
              <Menu className="size-5" aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side={getLocaleDirection(locale) === "rtl" ? "left" : "right"}
            closeLabel={toolT.navClose}
            className="app-nav-sheet w-72 max-w-[calc(100%-0.5rem)] gap-0 p-0"
            onOpenAutoFocus={(event) => {
              // Radix skips links by default, putting focus on the language
              // button below every destination.
              const sheet = event.currentTarget;
              if (!(sheet instanceof HTMLElement)) return;
              const link = sheet.querySelector<HTMLElement>('nav a[aria-current="page"]')
                ?? sheet.querySelector<HTMLElement>("nav a");
              if (!link) return;
              event.preventDefault();
              link.focus();
            }}
          >
            <SheetHeader className="min-h-16 shrink-0 justify-center border-b border-sidebar-border ps-5 pe-14 py-2">
              <SheetTitle className="flex items-center gap-3">
                <BrandMark className="app-brand-mark" />
                <span className="flex min-w-0 flex-col leading-tight text-start [overflow-wrap:anywhere]">
                  <span className="text-sm font-semibold tracking-tight text-foreground">
                    {siteConfig.name}
                  </span>
                  <span className="app-sheet-subtitle text-xs font-normal text-muted-foreground">
                    {toolT.brandTagline}
                  </span>
                </span>
              </SheetTitle>
              <SheetDescription className="sr-only">
                {toolT.brandTagline}
              </SheetDescription>
            </SheetHeader>
            <div
              className={cn(
                "app-nav-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-3",
                appMenu ? "py-2" : "py-5",
              )}
            >
              <NavLinks
                active={active}
                onNavigate={() => setOpen(false)}
              />
            </div>
            <div
              className={cn(
                "app-nav-footer shrink-0 border-t border-sidebar-border px-4",
                appMenu ? "py-2" : "py-4",
              )}
            >
              <LanguageSelector
                onLocaleSelected={() => setOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
