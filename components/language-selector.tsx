"use client";

import { Check, Globe2, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { pickerDialogProps, usePickerList } from "@/hooks/use-picker-list";
import { useShellOverlay } from "@/hooks/use-shell-overlay";
import { matchesQuery } from "@/lib/command";
import {
  getLocaleDefinition,
  getLocaleDirection,
  getNativeLocaleName,
  SUPPORTED_LOCALES,
  type Locale,
} from "@/lib/locale-config";
import { persistLocalePreference } from "@/lib/locale-preference";
import { cn } from "@/lib/utils";

/** Drops Latin combining marks so "espanol" can reach Español. */
function foldDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Search haystack for a locale: every name somebody might type to find it. The
 * English name and the language tag contribute the ASCII a Latin keyboard can
 * actually produce, so "jp" reaches 日本語, "br" reaches pt-BR and "portugues"
 * reaches both spellings of Português.
 */
export function localeMatchesQuery(locale: Locale, query: string): boolean {
  const definition = getLocaleDefinition(locale);
  return matchesQuery(
    foldDiacritics(
      [
        definition.nativeName,
        definition.englishName,
        locale,
        definition.intlLocale,
      ].join(" "),
    ),
    foldDiacritics(query),
  );
}

interface LanguageSelectorProps {
  /**
   * Called after a new language is stored, with that language, so a surface
   * hosting the picker (the mobile navigation sheet) can close itself and read
   * the stored value. Re-picking the current language is a no-op that only
   * closes the picker.
   */
  onLocaleSelected?: (nextLocale: Locale) => void;
}

/** Shown instead of the list when the filter matches nothing. */
export function LanguageEmptyState() {
  const { ui } = useI18n();

  return (
    <p
      role="status"
      className="px-3 py-8 text-center text-sm text-muted-foreground"
    >
      {ui.languageNoMatch}
    </p>
  );
}

interface LocaleOptionRowProps {
  candidate: Locale;
  /** Row the keyboard cursor sits on; announced through aria-activedescendant. */
  isActive: boolean;
  /** Language the page is currently rendered in. */
  isCurrent: boolean;
  onSelect: (candidate: Locale) => void;
  onHighlight: (candidate: Locale) => void;
}

/**
 * One language in the picker. The row carries its own `lang` and direction, so
 * a right-to-left candidate renders correctly inside a left-to-right page.
 */
export function LocaleOptionRow({
  candidate,
  isActive,
  isCurrent,
  onSelect,
  onHighlight,
}: LocaleOptionRowProps) {
  const definition = getLocaleDefinition(candidate);

  return (
    <div
      id={`language-option-${candidate}`}
      role="option"
      // The highlighted row is what aria-activedescendant points at, so it
      // carries the selection; the language in effect is marked separately.
      aria-selected={isActive}
      aria-current={isCurrent ? "true" : undefined}
      data-locale={candidate}
      onClick={() => onSelect(candidate)}
      // A stationary pointer must not steal the keyboard from the row the user
      // is steering with the arrow keys.
      onMouseMove={() => onHighlight(candidate)}
      lang={candidate}
      dir={getLocaleDirection(candidate)}
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-start outline-none",
        isActive
          ? "bg-accent text-accent-foreground"
          : "text-foreground hover:bg-accent/60",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 [overflow-wrap:anywhere]">
        <span className="text-sm font-medium">{definition.nativeName}</span>
        {definition.nativeName !== definition.englishName && (
          <span lang="en" dir="ltr" className="text-xs text-muted-foreground">
            {definition.englishName}
          </span>
        )}
      </span>
      {isCurrent && (
        <Check className="size-4 shrink-0" aria-hidden="true" />
      )}
    </div>
  );
}

/**
 * Language picker for the shell footer. Twenty-six options do not work as a
 * scroll-only menu, so the globe opens a filterable combobox that follows the
 * command palette's interaction model: type to narrow the list, arrows to walk
 * it, Enter to switch. The choice itself still travels through the locale
 * cookie, so it survives reloads and visits once the server render syncs.
 */
export function LanguageSelector({ onLocaleSelected }: LanguageSelectorProps) {
  const { locale, ui: uiCopy, tool: t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useShellOverlay("navigation");
  const [query, setQuery] = useState("");
  // The keyboard cursor tracks a locale rather than a row index, so a filtered
  // list can never leave it pointing past the end of the options.
  const [highlightedLocale, setHighlightedLocale] = useState<Locale>(locale);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentName = getNativeLocaleName(locale);
  const selectorLabel = uiCopy.languageSelectorLabel;
  const triggerLabel = `${selectorLabel}: ${currentName}`;

  const matches = useMemo(
    () => SUPPORTED_LOCALES.filter((item) => localeMatchesQuery(item, query)),
    [query],
  );

  // Open on the active language; once a filter hides it, the first match takes
  // over until the keyboard moves on deliberately.
  const activeLocale = matches.includes(highlightedLocale)
    ? highlightedLocale
    : matches[0];
  const { listRef, compactHint, canActivateOption } = usePickerList(activeLocale, query, 20);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlightedLocale(locale);
  }, [open, locale]);

  function selectLocale(nextLocale: Locale) {
    setOpen(false);
    if (nextLocale === locale) return;
    persistLocalePreference(nextLocale);
    onLocaleSelected?.(nextLocale);
    startTransition(() => router.refresh());
  }

  function moveHighlight(delta: 1 | -1) {
    if (!activeLocale) return;
    const current = matches.indexOf(activeLocale);
    setHighlightedLocale(
      matches[(current + delta + matches.length) % matches.length],
    );
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // While a CJK composition is open, Enter belongs to the IME, not the list.
    if (event.nativeEvent.isComposing) return;
    if (!activeLocale) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveHighlight(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveHighlight(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat || !canActivateOption()) return;
      selectLocale(activeLocale);
    }
  }

  // An empty result set leaves no listbox to point at, so the combobox stops
  // claiming an expanded popup rather than pointing aria-controls at nothing.
  const hasMatches = matches.length > 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={triggerLabel}
          title={triggerLabel}
          className={cn("gap-2", isPending && "opacity-70")}
        >
          <Globe2 className="size-4" aria-hidden="true" />
          <span className="max-w-28 truncate" lang={locale}>
            {currentName}
          </span>
        </Button>
      </DialogPrimitive.Trigger>

      {/* LocaleAnnouncer stays mounted after the mobile sheet closes. */}
      <DialogPortal>
        <DialogOverlay className="bg-black/45" />
        <DialogPrimitive.Content
          {...pickerDialogProps}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus({ preventScroll: true });
          }}
          dir={getLocaleDirection(locale)}
          className={cn(
            "app-language-panel fixed left-[50%] top-[12dvh] z-50 flex w-full max-w-[calc(100%-2rem)] translate-x-[-50%] flex-col overflow-hidden border bg-popover shadow-lg sm:max-w-md",
            "max-h-[76dvh] rounded-xl",
            "tool-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-98 data-[state=open]:zoom-in-98",
          )}
        >
          <DialogTitle className="sr-only">{selectorLabel}</DialogTitle>
          <DialogDescription className="sr-only" lang={locale}>
            {currentName}
          </DialogDescription>

          <div className="app-picker-search flex items-center gap-3 border-b border-border px-4 focus-within:border-ring">
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <input
              name="language"
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={compactHint ? t.commandTriggerLabel : uiCopy.languageSearchPlaceholder}
              role="combobox"
              aria-label={uiCopy.languageSearchPlaceholder}
              aria-expanded={hasMatches}
              aria-autocomplete="list"
              aria-controls={hasMatches ? "language-list" : undefined}
              aria-activedescendant={
                activeLocale ? `language-option-${activeLocale}` : undefined
              }
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-12 min-w-0 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
            />
            <DialogPrimitive.Close asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                aria-label={t.commandHintClose}
              >
                <X aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>

          {matches.length > 0 ? (
            <div
              id="language-list"
              ref={listRef}
              role="listbox"
              aria-label={selectorLabel}
              className="min-h-0 overflow-y-auto overscroll-contain p-2"
            >
              {matches.map((candidate) => (
                <LocaleOptionRow
                  key={candidate}
                  candidate={candidate}
                  isActive={candidate === activeLocale}
                  isCurrent={candidate === locale}
                  onSelect={selectLocale}
                  onHighlight={setHighlightedLocale}
                />
              ))}
            </div>
          ) : (
            <LanguageEmptyState />
          )}

          <div className="app-dialog-shortcuts hidden items-center gap-4 border-t border-border/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t.commandHintNavigate}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              {selectorLabel}
            </span>
            <span className="ms-auto flex items-center gap-1.5">
              <Kbd>esc</Kbd>
              {t.commandHintClose}
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-muted px-1 font-sans text-[0.7rem] text-muted-foreground">
      {children}
    </kbd>
  );
}
