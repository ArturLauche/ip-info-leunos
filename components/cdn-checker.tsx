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
import {
  CircleCheck,
  Shield,
  ShieldCheck,
  Sparkles,
  Globe,
  Activity,
  Waypoints,
  Binary,
  ExternalLink,
} from "lucide-react";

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

function formatCdnReason(
  code: CdnReasonCode | undefined,
  ui: UiCopy,
): string {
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

function formatCdnSignal(
  signal: string,
  ui: UiCopy,
): string {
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

function confidenceLabel(
  confidence: CdnResult["confidence"],
  t: ToolTranslation,
) {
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

interface DetailCardProps {
  icon: typeof Globe;
  label: string;
  value: string;
}

function DetailCard({ icon: Icon, label, value }: DetailCardProps) {
  return (
    <Card className="gap-2 py-4">
      <div className="flex items-center gap-2 px-5 text-muted-foreground">
        <Icon className="size-4 text-primary" />
        <p className="text-xs font-semibold uppercase tracking-wider">
          {label}
        </p>
      </div>
      <p className="px-5 text-sm font-semibold break-all text-foreground">
        {value}
      </p>
    </Card>
  );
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

  const { loading, error, result, run, retry, cancel, querySync } =
    useToolLookup<CdnResult>({
      buildApiUrl: (target) => `/api/cdn?target=${encodeURIComponent(target)}`,
      buildHref: (target) => `/cdn?target=${encodeURIComponent(target)}`,
      mapError: (checkError) =>
        getApiErrorMessage(checkError, t, t.cdnNetworkError),
      initialQuery: initialTarget,
    });

  const summary = result ? summarizeCdnResult(result, t, ui) : null;

  return (
    <div className="flex w-full flex-col gap-6">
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
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
          role="status"
          aria-busy="true"
        >
          <span className="sr-only">{t.cdnAnalyzing}</span>
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton
              key={index}
              className="h-24 rounded-xl"
              aria-hidden="true"
            />
          ))}
        </div>
      )}

      {error && (
        <ErrorPanel message={error} onRetry={retry} retryLabel={t.errorRetry} />
      )}

      {result && (
        <div className="tool-reveal flex flex-col gap-4">
          <Card className="gap-3 py-5">
            <div className="flex flex-wrap items-center gap-3 px-5">
              {result.reachable && result.usesCdn && result.reasonCode !== "generic_proxy_headers" ? (
                <CircleCheck className="size-5 text-success" />
              ) : (
                <Shield className="size-5 text-muted-foreground" />
              )}
              <p className="text-lg font-semibold text-foreground">{summary}</p>
              <Badge
                variant={confidenceVariant(result.confidence)}
                className="uppercase"
              >
                {confidenceLabel(result.confidence, t)}
              </Badge>
            </div>
            <p className="px-5 text-sm text-muted-foreground">
              {result.reachable ? formatCdnReason(result.reasonCode, ui) : ui.cdnReasonUnreachable}
            </p>
          </Card>

          {(!result.reachable || !result.usesCdn) && result.resolvedIps.length > 0 && (
            <Card className="gap-2 border bg-muted/30 py-5">
              <p className="px-5 text-sm font-medium text-foreground">
                {result.reachable ? t.cdnNoProviderMatch : t.resolvedAddresses}
              </p>
              <p className="px-5 text-sm text-muted-foreground">
                {t.cdnInspectIpsHint}
              </p>
              <div className="flex flex-wrap gap-2 px-5 pt-1">
                {result.resolvedIps.map((ip) => (
                  <Link
                    key={ip}
                    href={`/check?ip=${encodeURIComponent(ip)}`}
                    className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 font-mono text-xs text-foreground transition-colors hover:bg-muted/40"
                  >
                    {ip}
                    <ExternalLink className="size-3 rtl:rotate-180" />
                  </Link>
                ))}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <DetailCard
              icon={Globe}
              label={t.cdnTargetLabel}
              value={result.target}
            />
            <DetailCard
              icon={Activity}
              label={t.cdnHttpStatusLabel}
              value={result.status ? String(result.status) : t.cdnConfidenceNa}
            />
            <DetailCard
              icon={Sparkles}
              label={t.cdnProviderLabel}
              value={
                result.reasonCode === "generic_proxy_headers"
                  ? ui.cdnProviderUnknownProxy
                  : result.detectedCdn || t.cdnUnknown
              }
            />
          </div>

          {result.reachable && (
            <Card className="gap-3 py-5">
              <p className="flex items-center gap-2 px-5 text-sm font-medium text-foreground">
                <Binary className="size-4 text-primary" />
                {t.cdnMatchedSignals}
              </p>
              {result.matchedSignals.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 px-5">
                  {result.matchedSignals.map((signal) => (
                    <Badge key={signal} variant="secondary" className="font-mono">
                      {formatCdnSignal(signal, ui)}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="px-5 text-sm text-muted-foreground">
                  {t.cdnNoSignals}
                </p>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="gap-3 py-5">
              <p className="flex items-center gap-2 px-5 text-sm font-medium text-foreground">
                <Waypoints className="size-4 text-primary" />
                {t.cdnCnameChain}
              </p>
              {result.cnameChain.length > 0 ? (
                <ul className="space-y-1 px-5 text-sm text-muted-foreground">
                  {result.cnameChain.map((entry) => (
                    <li key={entry} className="font-mono break-all">
                      {entry}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 text-sm text-muted-foreground">
                  {t.cdnNoCname}
                </p>
              )}
            </Card>

            <Card className="gap-3 py-5">
              <p className="px-5 text-sm font-medium text-foreground">
                {t.cdnInterestingHeaders}
              </p>
              {result.headers.length > 0 ? (
                <ul className="space-y-1 px-5 text-sm text-muted-foreground">
                  {result.headers.map((header) => (
                    <li key={header.key} className="break-all">
                      <span className="font-mono text-foreground">
                        {header.key}
                      </span>
                      : {header.value}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 text-sm text-muted-foreground">
                  {t.cdnNoHeaders}
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
