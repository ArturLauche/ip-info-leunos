"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { useI18n } from "@/components/i18n-provider";
import { markToasterMounted, markToasterUnmounted } from "@/lib/notify";

function Toaster({ ...props }: ToasterProps) {
  const { tool } = useI18n();
  const { theme = "system" } = useTheme();

  // Child effects run first, so <Sonner> has subscribed to the toast store by
  // the time this marks the container as ready for lib/notify.
  useEffect(() => {
    markToasterMounted();
    return markToasterUnmounted;
  }, []);

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      closeButton
      toastOptions={{
        closeButtonAriaLabel: tool.commandHintClose,
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-popover group-[.toaster]:text-popover-foreground group-[.toaster]:border-border group-[.toaster]:rounded-lg group-[.toaster]:shadow-md group-[.toaster]:font-sans",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
