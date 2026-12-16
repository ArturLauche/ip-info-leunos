"use client";

import type { LucideIcon } from "lucide-react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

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
import { buildActionTargets, classifyQuery, matchesQuery } from "@/lib/command";
import { cn } from "@/lib/utils";

import {
  getNavDescription,
  getNavLabel,
  navGroups,
  type ToolKey,
} from "./nav-config";

/** Static map of tool key → icon, sourced from the navigation config. */
const TOOL_ICONS = Object.fromEntries(
  navGroups
    .flatMap((group) => group.items)
    .map((item) => [item.key, item.icon]),
) as Record<ToolKey, LucideIcon>;

const ALL_DESTINATIONS = navGroups.flatMap((group) => group.items);

interface ResolvedItem {
  id: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  href: string;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Spotlight-style command palette: a centered search surface that turns a typed
 * query into smart deep links (IP / domain / ASN) and filters the tool pages as
 * navigation destinations. Built on the shared Radix dialog primitive.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const i18n = useI18n();
  const t = i18n.tool;
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const classification = useMemo(() => classifyQuery(query), [query]);

  const actionItems = useMemo<ResolvedItem[]>(
    () =>
      buildActionTargets(classification).map((target) => ({
        id: `action:${target.href}`,
        icon: TOOL_ICONS[target.tool],
        title: getNavLabel(target.tool, i18n),
        subtitle: classification.value,
        href: target.href,
      })),
    [classification, i18n],
  );

  const pageItems = useMemo<ResolvedItem[]>(() => {
    const items = ALL_DESTINATIONS.map((item) => ({
      id: `page:${item.key}`,
      icon: item.icon,
      title: getNavLabel(item.key, i18n),
      subtitle: getNavDescription(item.key, i18n),
      href: item.href,
    }));
    return items.filter((item) =>
      matchesQuery(`${item.title} ${item.subtitle} ${item.href}`, query),
    );
  }, [i18n, query]);

  const items = useMemo(
    () => [...actionItems, ...pageItems],
    [actionItems, pageItems],
  );

  // Reset the query and selection each time the palette opens.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
  }, [open]);

  // Keep the highlighted row valid as the result set changes while typing.
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep the active row scrolled into view during keyboard navigation.
  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`,
    );
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const select = (item: ResolvedItem) => {
    returnFocus.current = null;
    onOpenChange(false);
    router.push(item.href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + items.length) % items.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = items[activeIndex];
      if (item) select(item);
    }
  };

  const renderItem = (item: ResolvedItem, index: number) => {
    const Icon = item.icon;
    const isActive = index === activeIndex;
    return (
      <div
        key={item.id}
        id={`command-item-${index}`}
        role="option"
        aria-selected={isActive}
        data-index={index}
        onClick={() => select(item)}
        // A stationary pointer must not change the keyboard selection when
        // suggestions appear beneath it as the user opens or types.
        onMouseMove={() => setActiveIndex(index)}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-start outline-none",
          isActive
            ? "bg-accent text-accent-foreground"
            : "text-foreground hover:bg-accent/60",
        )}
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-md border bg-card",
            isActive ? "border-border" : "border-border/60",
          )}
        >
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{item.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {item.subtitle}
          </span>
        </span>
        {isActive && (
          <CornerDownLeft
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
        )}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        {/* Plain dim scrim without blur; the surface below is opaque. */}
        <DialogOverlay className="command-scrim bg-black/45" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(event) => {
            // A shortcut can originate in a query field or either navigation bar.
            const origin = document.activeElement;
            returnFocus.current = origin instanceof HTMLElement ? origin : null;
            event.preventDefault();
            inputRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // A newly opened dialog or a destination page may already have focus.
            if (document.activeElement === document.body) {
              returnFocus.current?.focus({ preventScroll: true });
              returnFocus.current = null;
            }
          }}
          className={cn(
            "app-command-panel fixed left-[50%] top-[12dvh] z-50 flex w-full max-w-[calc(100%-2rem)] translate-x-[-50%] flex-col overflow-hidden border bg-popover shadow-lg sm:max-w-xl",
            "max-h-[76dvh] rounded-xl",
          )}
        >
          <DialogTitle className="sr-only">{t.commandTriggerLabel}</DialogTitle>
          <DialogDescription className="sr-only">
            {t.commandPlaceholder}
          </DialogDescription>

          <div className="flex items-center gap-3 border-b border-border px-4 focus-within:border-ring">
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <input
              name="command"
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t.commandPlaceholder}
              role="combobox"
              aria-label={t.commandPlaceholder}
              aria-expanded="true"
              aria-haspopup="listbox"
              aria-autocomplete="list"
              aria-controls="command-list"
              aria-activedescendant={
                items.length > 0 ? `command-item-${activeIndex}` : undefined
              }
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-12 min-w-0 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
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

          <div
            id="command-list"
            ref={listRef}
            role="listbox"
            aria-label={t.commandPlaceholder}
            className="min-h-0 max-h-[min(60dvh,24rem)] overflow-y-auto overscroll-contain p-2"
          >
            {items.length > 0 && (
              <>
                {actionItems.length > 0 && (
                  <div
                    role="group"
                    aria-labelledby="command-group-actions"
                    className="mb-1"
                  >
                    <p
                      id="command-group-actions"
                      className="px-3 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      {t.commandGroupActions}
                    </p>
                    {actionItems.map((item, index) => renderItem(item, index))}
                  </div>
                )}
                {pageItems.length > 0 && (
                  <div role="group" aria-labelledby="command-group-pages">
                    <p
                      id="command-group-pages"
                      className="px-3 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      {t.commandGroupPages}
                    </p>
                    {pageItems.map((item, index) =>
                      renderItem(item, actionItems.length + index),
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          {items.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t.commandEmpty}
            </p>
          )}

          <div className="app-dialog-shortcuts hidden items-center gap-4 border-t border-border/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t.commandHintNavigate}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              {t.commandHintSelect}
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
