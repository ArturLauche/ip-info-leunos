"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { writeClipboardText } from "@/lib/clipboard";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  label: string;
  copiedLabel: string;
  failedLabel: string;
  className?: string;
  showLabel?: boolean;
  /** Short text shown with `showLabel`; `label` remains the accessible name. */
  visibleLabel?: string;
} & (
  | { text: string; copyKey?: never }
  // Deferred text only runs on click. The key changes when its output changes.
  | { text: () => string; copyKey: unknown }
);

/** Shared clipboard feedback for technical values and complete results. */
export function CopyButton({
  text,
  copyKey,
  label,
  copiedLabel,
  failedLabel,
  className,
  showLabel = false,
  visibleLabel,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copyAttempt = useRef(0);

  const valueKey = typeof text === "string" ? text : copyKey;
  // Invalidate pending feedback as soon as a different value is committed.
  useLayoutEffect(() => {
    setCopied(false);
    return () => {
      copyAttempt.current += 1;
      clearTimeout(resetTimer.current);
    };
  }, [valueKey]);

  const handleCopy = async () => {
    const attempt = ++copyAttempt.current;
    const isCurrent = () => attempt === copyAttempt.current;
    clearTimeout(resetTimer.current);
    setCopied(false);

    try {
      await writeClipboardText(typeof text === "function" ? text() : text);
      if (!isCurrent()) return;

      setCopied(true);
      void notify("success", copiedLabel, isCurrent);
      resetTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      if (isCurrent()) void notify("error", failedLabel, isCurrent);
    }
  };

  return (
    <Button
      type="button"
      variant={showLabel ? "outline" : "ghost"}
      size={showLabel ? "sm" : "icon"}
      onClick={handleCopy}
      aria-label={label}
      title={label}
      className={cn("shrink-0 text-muted-foreground hover:text-foreground", className)}
    >
      {copied ? (
        <Check className="tool-section-reveal size-4 text-success" aria-hidden="true" />
      ) : (
        <Copy className="size-4" aria-hidden="true" />
      )}
      {showLabel && (visibleLabel ?? label)}
    </Button>
  );
}
