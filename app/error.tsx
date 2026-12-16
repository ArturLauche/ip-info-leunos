"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Route-level error boundary inside the app shell, so it shares the layout's
 * I18nProvider and speaks the language the server negotiated.
 */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const { tool: t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="app-recovery flex flex-1 flex-col items-center justify-center px-4 py-10 outline-none"
    >
      <Card className="w-full max-w-md items-start gap-3 p-5 [overflow-wrap:anywhere] sm:p-6">
        <span className="flex size-9 items-center justify-center rounded-lg bg-destructive/10 text-destructive ring-1 ring-inset ring-destructive/20">
          <AlertTriangle aria-hidden="true" className="size-4" />
        </span>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          {t.errorTitle}
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          {t.errorDescription}
        </p>
        {error.digest && (
          <p className="font-mono text-xs break-all text-muted-foreground">
            {error.digest}
          </p>
        )}
        <Button type="button" onClick={reset} className="mt-2 h-auto min-h-9 max-w-full whitespace-normal pointer-coarse:min-h-11">
          <RotateCw aria-hidden="true" className="size-4" />
          {t.errorRetry}
        </Button>
      </Card>
    </main>
  );
}
