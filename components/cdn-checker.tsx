"use client";

import { getApiErrorMessage } from "@/lib/api/error-message";
import type { ToolTranslation } from "@/lib/tool-i18n";
import type { UiCopy } from "@/lib/ui-copy";
import type { CdnReasonCode } from "@/lib/cdn-detection";
import { EmptyState } from "@/components/empty-state";
import { useI18n } from "@/components/i18n-provider";
import { ErrorPanel } from "@/components/error-panel";
import { ToolSearchForm } from "@/components/tool-search-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToolLookup } from "@/hooks/use-tool-lookup";
import Link from "next/link";
import { CircleCheck, Shield, ShieldCheck, Waypoints, Binary, ExternalLink } from "lucide-react";

interface HeaderPair {
  key: string;
  value: string;
}

interface CdnResult {
  target: string;
  reachable: boolean;
  status?: number;
  usesCdn: boolean;
  detectedCdn: string | null;
  confidence: "high" | "medium" | "low" | null;
  reason: string;
  reasonCode?: CdnReasonCode;
  matchedSignals: string[];
  resolvedIps: string[];
  cnameChain: string[];
  headers: HeaderPair[];
}

function formatCdnReason(code: CdnReasonCode | undefined, ui: UiCopy): string {
  switch (code) {
    case "matched_signals":
      return ui.cdnReasonMatchedSignals;
    case "google_fingerprint":
      return ui.cdnReasonGoogleFingerprint;
    case "microsoft_fingerprint":
      return ui.cdnReasonMicrosoftFingerprint;
    case "generic_proxy_headers":
      return ui.cdnReasonGenericProxyHeaders;
    case "unreachable":
      return ui.cdnReasonUnreachable;
    default:
      return ui.cdnReasonNoKnownSignature;
  }
}

function formatCdnSignal(signal: string, ui: UiCopy): string {
  if (signal.startsWith("header-value:")) {
    return `${ui.cdnSignalHeaderValue}: ${signal.slice("header-value:".length)}`;
  }
  if (signal.startsWith("header:")) {
    return `${ui.cdnSignalHeader}: ${signal.slice("header:".length)}`;
  }
  if (signal.startsWith("dns:")) {
    return `${ui.cdnSignalDns}: ${signal.slice("dns:".length)}`;
  }
  return signal;
}

function confidenceLabel(confidence: CdnResult["confidence"], t: ToolTranslation) {
  if (confidence === "high") return t.cdnConfidenceHigh;
  if (confidence === "medium") return t.cdnConfidenceMedium;
  if (confidence === "low") return t.cdnConfidenceLow;
  return t.cdnConfidenceNa;
}

function confidenceVariant(
  confidence: CdnResult["confidence"],
): "success" | "warning" | "info" | "secondary" {
  if (confidence === "high") return "success";
  if (confidence === "medium") return "warning";
  if (confidence === "low") return "info";
  return "secondary";
}

interface CdnCheckerProps {
  initialTarget?: string;
}

function summarizeCdnResult(result: CdnResult, t: ToolTranslation, ui: UiCopy) {
  if (!result.reachable) return t.cdnSummaryUnreachable;
  if (result.reasonCode === "generic_proxy_headers") return ui.cdnProviderUnknownProxy;
  if (!result.usesCdn) return t.cdnSummaryNoMatch;
  return result.detectedCdn
    ? `${t.cdnSummaryDetected}: ${result.detectedCdn}`
    : t.cdnSummaryDetected;
}

export function CdnChecker({ initialTarget = "" }: CdnCheckerProps) {
  const { tool: t, ui } = useI18n();

  const { loading, error, result, run, retry, cancel, querySync } = useToolLookup<CdnResult>({
    buildApiUrl: (target) => `/api/cdn?target=${encodeURIComponent(target)}`,
    buildHref: (target) => `/cdn?target=${encodeURIComponent(target)}`,
    mapError: (checkError) => getApiErrorMessage(checkError, t, t.cdnNetworkError),
    initialQuery: initialTarget,
  });

  const summary = result ? summarizeCdnResult(result, t, ui) : null;

  return (
    <div className="flex w-full flex-col gap-4">
      <ToolSearchForm
        initialValue={querySync.query}
        syncKey={querySync.revision}
        placeholder={t.targetPlaceholder}
        ariaLabel={t.cdnTargetLabel}
        submitLabel={t.cdnAnalyzeButton}
        loadingLabel={t.cdnAnalyzing}
        loading={loading}
        resultMessage={result ? `${t.cdnTargetLabel}: ${result.target}. ${summary}` : undefined}
        onCancel={cancel}
        cancelLabel={t.cancelLookup}
        onSubmit={run}
      />

      {!loading && !error && !result && (
        <EmptyState
          icon={ShieldCheck}
          title={t.cdnEmptyTitle}
          description={t.cdnEmptyDescription}
        />
      )}

      {loading && (
        <div className="flex flex-col gap-4" role="status" aria-busy="true">
          <span className="sr-only">{t.cdnAnalyzing}</span>
          <Skeleton className="h-44 rounded-lg" aria-hidden="true" />
          <Skeleton className="h-28 rounded-lg" aria-hidden="true" />
        </div>
      )}

      {error && <ErrorPanel message={error} onRetry={retry} retryLabel={t.errorRetry} />}

      {result && (
        <div className="flex flex-col gap-4">
          <Card className="gap-0 overflow-hidden py-0 [overflow-wrap:anywhere]">
            <div className="space-y-1.5 p-4">
              <div className="flex flex-wrap items-center gap-2">
                {result.reachable &&
                result.usesCdn &&
                result.reasonCode !== "generic_proxy_headers" ? (
                  <CircleCheck aria-hidden className="size-5 text-success" />
                ) : (
                  <Shield aria-hidden className="size-5 text-muted-foreground" />
                )}
                <h2 className="text-base font-semibold tracking-tight">{summary}</h2>
                <Badge variant={confidenceVariant(result.confidence)}>
                  {confidenceLabel(result.confidence, t)}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {result.reachable
                  ? formatCdnReason(result.reasonCode, ui)
                  : ui.cdnReasonUnreachable}
              </p>
            </div>
            <dl className="grid gap-px border-t bg-border sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)] [&>div]:bg-card [&>div]:px-4 [&>div]:py-3 [&_dd]:mt-1 [&_dd]:text-sm [&_dd]:font-medium [&_dt]:text-xs [&_dt]:text-muted-foreground">
              <div>
                <dt>{t.cdnTargetLabel}</dt>
                <dd className="font-mono">
                  <bdi>{result.target}</bdi>
                </dd>
              </div>
              <div>
                <dt>{t.cdnHttpStatusLabel}</dt>
                <dd>{result.status ? <code>{result.status}</code> : t.cdnConfidenceNa}</dd>
              </div>
              <div>
                <dt>{t.cdnProviderLabel}</dt>
                <dd>
                  {result.reasonCode === "generic_proxy_headers"
                    ? ui.cdnProviderUnknownProxy
                    : result.detectedCdn || t.cdnUnknown}
                </dd>
              </div>
            </dl>
          </Card>

          {(!result.reachable || !result.usesCdn) && result.resolvedIps.length > 0 && (
            <Card className="gap-2 border bg-muted/30 py-4">
              <p className="px-4 text-sm font-medium text-foreground">
                {result.reachable ? t.cdnNoProviderMatch : t.resolvedAddresses}
              </p>
              <p className="px-4 text-sm text-muted-foreground">{t.cdnInspectIpsHint}</p>
              <div className="flex flex-wrap gap-2 px-4 pt-1">
                {result.resolvedIps.map((ip) => (
                  <Link
                    key={ip}
                    href={`/check?ip=${encodeURIComponent(ip)}`}
                    className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-md border bg-card px-2.5 py-1 font-mono text-xs text-foreground transition-colors hover:bg-muted/40"
                  >
                    <span className="min-w-0 break-all">{ip}</span>
                    <ExternalLink className="size-3 shrink-0 rtl:rotate-180" />
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {result.reachable && (
            <Card className="gap-2 py-4">
              <h3 className="flex items-center gap-2 px-4 text-sm font-semibold">
                <Binary className="size-4 text-primary" />
                {t.cdnMatchedSignals}
              </h3>
              {result.matchedSignals.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 px-4">
                  {result.matchedSignals.map((signal) => (
                    <Badge key={signal} variant="secondary" className="font-mono">
                      {formatCdnSignal(signal, ui)}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="px-4 text-sm text-muted-foreground">{t.cdnNoSignals}</p>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="gap-2 py-4">
              <h3 className="flex items-center gap-2 px-4 text-sm font-semibold">
                <Waypoints className="size-4 text-primary" />
                {t.cdnCnameChain}
              </h3>
              {result.cnameChain.length > 0 ? (
                <ul className="divide-y px-4 font-mono text-[0.8125rem] leading-5 [&>li]:py-1">
                  {result.cnameChain.map((entry) => (
                    <li key={entry} className="font-mono break-all">
                      {entry}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 text-sm text-muted-foreground">{t.cdnNoCname}</p>
              )}
            </Card>

            <Card className="gap-2 py-4">
              <h3 className="px-4 text-sm font-semibold">{t.cdnInterestingHeaders}</h3>
              {result.headers.length > 0 ? (
                <ul className="divide-y px-4 font-mono text-[0.8125rem] leading-5 [&>li]:py-1">
                  {result.headers.map((header) => (
                    <li key={header.key} className="break-all text-muted-foreground">
                      <span className="font-mono text-foreground">{header.key}</span>:{" "}
                      {header.value}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 text-sm text-muted-foreground">{t.cdnNoHeaders}</p>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
