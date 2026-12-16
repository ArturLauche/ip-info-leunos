"use client";

import { useEffect, useState } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { globalErrorCopy } from "@/lib/global-error-copy";
import {
  DEFAULT_LOCALE,
  getLocaleDirection,
  resolveLocale,
  type Locale,
} from "@/lib/locale-config";
import { readClientLocalePreference } from "@/lib/locale-preference";

/**
 * Root-layout error boundary. Only renders when the root layout itself fails,
 * so it cannot use the app shell, ThemeProvider, or server-negotiated locale:
 * it ships its own minimal <html>/<body> with font variables, resolves locale
 * from the browser, and offers a plain reload. Deliberately unstyled beyond
 * system-safe inline CSS so it never depends on the (possibly broken) layout.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    setLocale(
      readClientLocalePreference() ??
        resolveLocale(navigator.languages?.join(",") ?? navigator.language ?? null),
    );
  }, []);

  useEffect(() => {
    console.error(error);
  }, [error]);

  const t = globalErrorCopy[locale];

  return (
    <html lang={locale} dir={getLocaleDirection(locale)}>
      <body
        style={{
          margin: 0,
          colorScheme: "light dark",
          color: "CanvasText",
          background: "Canvas",
          fontFamily: "var(--font-geist-sans, system-ui), sans-serif",
        }}
        className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}
      >
        <main
          style={{
            boxSizing: "border-box",
            overflowWrap: "anywhere",
            display: "flex",
            minHeight: "100vh",
            alignItems: "center",
            justifyContent: "center",
            padding: "min(2rem, 8vw) min(1rem, 4vw)",
            lineHeight: 1.6,
          }}
        >
          <div
            style={{
              boxSizing: "border-box",
              width: "100%",
              maxWidth: "28rem",
              padding: "min(1.5rem, 5vw)",
              borderRadius: "0.5rem",
              border: "1px solid GrayText",
            }}
          >
            <h1 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 600 }}>{t.title}</h1>
            <p
              style={{
                marginTop: "0.5rem",
                fontSize: "0.875rem",
                opacity: 0.7,
              }}
            >
              {t.description}
            </p>
            {error.digest && (
              <p
                style={{
                  marginTop: "0.5rem",
                  fontSize: "0.75rem",
                  fontFamily: "var(--font-geist-mono, ui-monospace), monospace",
                  opacity: 0.8,
                }}
              >
                {error.digest}
              </p>
            )}
            <button
              type="button"
              onClick={reset}
              style={{
                marginTop: "1rem",
                maxWidth: "100%",
                padding: "0.625rem min(1.25rem, 5vw)",
                borderRadius: "0.375rem",
                border: "1px solid currentColor",
                background: "CanvasText",
                color: "Canvas",
                minHeight: "44px",
                fontFamily: "inherit",
                cursor: "pointer",
                fontSize: "0.875rem",
                fontWeight: 500,
              }}
            >
              {t.retry}
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
