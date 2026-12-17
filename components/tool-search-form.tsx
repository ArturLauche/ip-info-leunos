"use client";

import { Loader2, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";

import { LiveRegion } from "@/components/live-region";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ToolSearchFormProps {
  initialValue?: string;
  /** Changes only for external navigation, including a reset to the same value. */
  syncKey?: number;
  placeholder: string;
  ariaLabel?: string;
  submitLabel: string;
  loadingLabel?: string;
  loading?: boolean;
  /**
   * Announced once a result replaces the loading skeleton (which announces the
   * pending state itself). Leave undefined while there is no result.
   */
  resultMessage?: string;
  onSubmit: (value: string) => void;
  onCancel?: () => void;
  cancelLabel?: string;
  /**
   * Shrinks the control to a quiet toolbar once a result owns the screen
   * (used by the ASN checker after a successful lookup).
   */
  compact?: boolean;
}

/**
 * Shared single-field search form for the tool pages. Name the input directly
 * to avoid a clipped one-pixel label box painting beside it at reduced zoom.
 */
export function ToolSearchForm({
  initialValue = "",
  syncKey = 0,
  placeholder,
  ariaLabel,
  submitLabel,
  loadingLabel,
  loading = false,
  resultMessage,
  onSubmit,
  onCancel,
  cancelLabel,
  compact = false,
}: ToolSearchFormProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputLabel = ariaLabel || placeholder;
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue, syncKey]);

  // Submitting disables the button and cancelling removes it. Keep keyboard
  // focus in the form without reopening the virtual keyboard after a tap.
  const keepKeyboardFocus = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) inputRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    onSubmit(trimmed);
  };

  // In the compact toolbar the submit action stays quiet until the query is
  // edited, so the result below keeps the visual lead.
  const edited = value.trim() !== initialValue.trim();

  return (
    <form
      onSubmit={handleSubmit}
      className="app-search-form flex w-full flex-col gap-2 sm:flex-row"
      aria-busy={loading}
    >
      <div className="relative min-w-0 sm:flex-1">
        {/* A real label (not only aria-label) so the field has an associated
            accessible name: it is announced reliably, is a click target, and
            works with voice-control "click <name>". */}
        <label htmlFor={inputId} className="sr-only">
          {inputLabel}
        </label>
        {/* Targets are IPs, hostnames and ASNs: always left-to-right. In an RTL
            page bidi rules would reorder "::1" or a trailing dot, so the field
            and its icon use physical sides on purpose. */}
        <Search
          className={cn(
            "pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground",
            compact && "left-3",
          )}
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          id={inputId}
          name="q"
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="search"
          spellCheck={false}
          dir="ltr"
          className={cn(
            "h-10 bg-card pl-10 font-mono text-sm placeholder:font-sans pointer-coarse:h-11 dark:bg-card",
            compact && "h-9 pl-9 text-[0.8125rem]",
          )}
        />
      </div>
      <Button
        type="submit"
        size={compact ? "default" : "lg"}
        variant={compact && !edited ? "outline" : "default"}
        onClick={keepKeyboardFocus}
        disabled={loading || !value.trim()}
        className={cn(
          "h-auto min-h-10 max-w-full shrink-0 whitespace-normal sm:min-w-32 pointer-coarse:min-h-11",
          compact && "min-h-9 sm:min-w-28",
        )}
      >
        {loading ? (
          <>
            <Loader2 className="lookup-spinner size-4 animate-spin" aria-hidden="true" />
            {loadingLabel || submitLabel}
          </>
        ) : (
          submitLabel
        )}
      </Button>
      {loading && onCancel && cancelLabel && (
        <Button
          type="button"
          variant="outline"
          onClick={(event) => {
            keepKeyboardFocus(event);
            onCancel();
          }}
          className={cn(
            "h-auto min-h-10 max-w-full shrink-0 whitespace-normal pointer-coarse:min-h-11",
            compact && "min-h-9",
          )}
        >
          {cancelLabel}
        </Button>
      )}
      <LiveRegion>{resultMessage}</LiveRegion>
    </form>
  );
}
