"use client";

import { EmptyState } from "@/components/empty-state";
import { useI18n } from "@/components/i18n-provider";
import { CopyButton } from "@/components/copy-button";
import { ErrorPanel } from "@/components/error-panel";
import { ResultPanel } from "@/components/result-panel";
import { ToolSearchForm } from "@/components/tool-search-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToolLookup } from "@/hooks/use-tool-lookup";
import { getApiErrorMessage } from "@/lib/api/error-message";
import { Activity } from "lucide-react";
import { useState } from "react";

interface WhoisSummary {
  registrar?: string;
  created?: string;
  expires?: string;
  updated?: string;
  status: string[];
  nameservers: string[];
}

interface WhoisResult {
  target: string;
  server: string;
  raw: string;
  summary?: WhoisSummary;
  refer?: string;
  noteCode?: "iana_only" | "rdap_fallback";
}

interface WhoisCheckerProps {
  initialTarget?: string;
}

function SummaryRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;

  return (
    <div className="app-whois-row grid grid-cols-1 items-baseline gap-1.5 py-2.5 sm:grid-cols-[minmax(9rem,22%)_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[0.8125rem] font-medium break-words text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 font-mono text-[0.8125rem] leading-5 [overflow-wrap:anywhere] text-foreground">
        {value}
      </dd>
    </div>
  );
}

export function WhoisChecker({ initialTarget = "" }: WhoisCheckerProps) {
  const [showRaw, setShowRaw] = useState(false);
  const { tool: t, core } = useI18n();

  const { loading, error, result, run, retry, cancel, querySync } =
    useToolLookup<WhoisResult>({
      buildApiUrl: (target) =>
        `/api/whois?target=${encodeURIComponent(target)}`,
      buildHref: (target) => `/whois?target=${encodeURIComponent(target)}`,
      mapError: (lookupError) =>
        getApiErrorMessage(lookupError, t, t.whoisLookupError),
      initialQuery: initialTarget,
      onStart: () => setShowRaw(false),
    });

  return (
    <div className="flex w-full flex-col gap-4">
      <ToolSearchForm
        initialValue={querySync.query}
        syncKey={querySync.revision}
        placeholder={t.whoisPlaceholder}
        ariaLabel={t.whoisFor}
        submitLabel={t.whoisLookupButton}
        loadingLabel={t.lookupInProgress}
        loading={loading}
        resultMessage={result ? `${t.whoisFor} ${result.target}` : undefined}
        onCancel={cancel}
        cancelLabel={t.cancelLookup}
        onSubmit={run}
      />

      {!loading && !error && !result && (
        <EmptyState
          icon={Activity}
          title={t.whoisEmptyTitle}
          description={t.whoisEmptyDescription}
        />
      )}

      {loading && (
        <div
          className="grid gap-4 md:grid-cols-2"
          role="status"
          aria-busy="true"
        >
          <span className="sr-only">{t.lookupInProgress}</span>
          <Skeleton className="h-28 rounded-lg" aria-hidden="true" />
          <Skeleton className="h-28 rounded-lg" aria-hidden="true" />
          <Skeleton className="h-28 rounded-lg" aria-hidden="true" />
          <Skeleton className="h-28 rounded-lg" aria-hidden="true" />
        </div>
      )}

      {error && (
        <ErrorPanel message={error} onRetry={retry} retryLabel={t.errorRetry} />
      )}

      {result && (
        <ResultPanel title={`${t.whoisFor} ${result.target}`}>
          <dl className="divide-y divide-border/70">
            <div className="app-whois-row grid grid-cols-1 items-baseline gap-1.5 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(9rem,22%)_minmax(0,1fr)] sm:gap-4">
              <dt className="text-[0.8125rem] font-medium break-words text-muted-foreground">
                {t.queriedServer}
              </dt>
              <dd className="min-w-0 font-mono text-[0.8125rem] leading-5 [overflow-wrap:anywhere] text-foreground">
                {result.server}
              </dd>
            </div>
            {result.refer && (
              <div className="app-whois-row grid grid-cols-1 items-baseline gap-1.5 py-2.5 last:pb-0 sm:grid-cols-[minmax(9rem,22%)_minmax(0,1fr)] sm:gap-4">
                <dt className="text-[0.8125rem] font-medium break-words text-muted-foreground">
                  {t.referralSource}
                </dt>
                <dd className="min-w-0 font-mono text-[0.8125rem] leading-5 [overflow-wrap:anywhere] text-foreground">
                  {result.refer}
                </dd>
              </div>
            )}
            {result.summary && (
              <>
                <SummaryRow
                  label={t.whoisRegistrar}
                  value={result.summary.registrar}
                />
                <SummaryRow
                  label={t.whoisCreated}
                  value={result.summary.created}
                />
                <SummaryRow
                  label={t.whoisUpdated}
                  value={result.summary.updated}
                />
                <SummaryRow
                  label={t.whoisExpires}
                  value={result.summary.expires}
                />
              </>
            )}
          </dl>
          {result.noteCode && (
            <p className="text-xs text-muted-foreground">
              {result.noteCode === "iana_only"
                ? t.whoisNoteIana
                : t.whoisNoteRdap}
            </p>
          )}

          {result.summary &&
            (result.summary.status.length > 0 ||
              result.summary.nameservers.length > 0) && (
              <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
                <div>
                  <p className="text-[0.8125rem] font-medium text-muted-foreground">
                    {t.whoisStatusLabel}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {result.summary.status.length > 0 ? (
                      result.summary.status.map((status) => (
                        <Badge
                          key={status}
                          variant="secondary"
                          className="font-normal"
                        >
                          {status}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">-</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-[0.8125rem] font-medium text-muted-foreground">
                    {t.whoisNameservers}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-sm text-muted-foreground">
                    {result.summary.nameservers.length > 0 ? (
                      result.summary.nameservers.map((nameserver) => (
                        <li
                          key={nameserver}
                          className="font-mono break-all text-foreground"
                        >
                          {nameserver}
                        </li>
                      ))
                    ) : (
                      <li>-</li>
                    )}
                  </ul>
                </div>
              </div>
            )}

          <div className="app-result-actions flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              aria-expanded={showRaw}
              aria-controls={showRaw ? "whois-raw-result" : undefined}
              onClick={() => setShowRaw((value) => !value)}
            >
              {showRaw ? t.whoisHideRaw : t.whoisShowRaw}
            </Button>
            {result.raw && (
              <CopyButton
                text={result.raw}
                label={t.copyRawOutput}
                copiedLabel={core.copiedToClipboard}
                failedLabel={core.copyFailed}
                showLabel
              />
            )}
          </div>

          {showRaw && (
            <pre
              dir="ltr"
              id="whois-raw-result"
              className="max-h-[32rem] overflow-auto overscroll-contain rounded-md border bg-muted p-4 font-mono text-xs break-words whitespace-pre-wrap text-foreground"
              tabIndex={0}
            >
              {result.raw || t.noWhoisData}
            </pre>
          )}
        </ResultPanel>
      )}
    </div>
  );
}
