"use client";

import { EmptyState } from "@/components/empty-state";
import { useI18n } from "@/components/i18n-provider";
import { CopyButton } from "@/components/copy-button";
import { ErrorPanel } from "@/components/error-panel";
import { ResultPanel } from "@/components/result-panel";
import { ToolSearchForm } from "@/components/tool-search-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToolLookup } from "@/hooks/use-tool-lookup";
import { useSegmentHighlight } from "@/hooks/use-segment-highlight";
import { formatDnsRecordValue, type DnsRecord } from "@/lib/dns-records";
import type { DnsLookupErrorCode } from "@/lib/dns-errors";
import { getApiErrorMessage } from "@/lib/api/error-message";
import type { ToolTranslation } from "@/lib/tool-i18n";
import type { UiCopy } from "@/lib/ui-copy";
import { cn } from "@/lib/utils";
import { Network, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";

interface DnsAddress {
  address: string;
  family: number;
}

export interface DnsResult {
  target: string;
  addresses: DnsAddress[];
  records: DnsRecord[];
  lookupError?: string | null;
  lookupErrorCode?: DnsLookupErrorCode | null;
  recordErrors?: Array<{
    type: string;
    error?: string;
    errorCode?: DnsLookupErrorCode;
  }>;
}

function formatDnsError(
  code: DnsLookupErrorCode | null | undefined,
  ui: UiCopy,
): string {
  switch (code) {
    case "timeout":
      return ui.dnsErrorTimeout;
    case "temporary":
      return ui.dnsErrorTemporary;
    default:
      return ui.dnsErrorUnknown;
  }
}

export function getDnsResultPresentation(
  result: DnsResult,
  t: ToolTranslation,
  ui: UiCopy,
) {
  const title = `${t.dnsRecordsFor} ${result.target}`;
  const notes = (result.recordErrors ?? [])
    .filter(({ errorCode }) => errorCode !== "not_found")
    .map(({ type, errorCode }) => ({
      label: type,
      message: formatDnsError(errorCode, ui),
    }));

  if (
    result.lookupErrorCode !== "not_found" &&
    (result.lookupErrorCode || result.lookupError)
  ) {
    notes.unshift({
      label: t.resolvedAddresses,
      message: formatDnsError(result.lookupErrorCode, ui),
    });
  }

  const announcement = notes.length
    ? `${title}. ${t.dnsRecordNotes}. ${notes.map(({ label, message }) => `${label}: ${message}`).join(" ")}`
    : result.records.length
      ? title
      : `${title}. ${t.dnsNoRecords}`;

  return { title, notes, announcement };
}

interface DnsCheckerProps {
  initialTarget?: string;
}

export function DnsChecker({ initialTarget = "" }: DnsCheckerProps) {
  const [selectedType, setSelectedType] = useState("ALL");
  const [showRaw, setShowRaw] = useState(false);
  const { tool: t, ui, core } = useI18n();

  const { loading, error, result, run, retry, cancel, querySync } =
    useToolLookup<DnsResult>({
      buildApiUrl: (target) => `/api/dns?target=${encodeURIComponent(target)}`,
      buildHref: (target) => `/dns?target=${encodeURIComponent(target)}`,
      mapError: (lookupError) =>
        getApiErrorMessage(lookupError, t, t.dnsLookupError),
      initialQuery: initialTarget,
      onStart: () => {
        setSelectedType("ALL");
        setShowRaw(false);
      },
    });

  const recordTypes = useMemo(() => {
    if (!result) return [];
    return [...new Set(result.records.map((record) => record.type))].sort();
  }, [result]);

  const visibleRecords = useMemo(() => {
    if (!result) return [];
    if (selectedType === "ALL") return result.records;
    return result.records.filter((record) => record.type === selectedType);
  }, [result, selectedType]);

  const presentation = result ? getDnsResultPresentation(result, t, ui) : null;

  return (
    <div className="flex w-full flex-col gap-6">
      <ToolSearchForm
        initialValue={querySync.query}
        syncKey={querySync.revision}
        placeholder={t.targetPlaceholder}
        ariaLabel={t.dnsRecordsFor}
        submitLabel={t.dnsLookupButton}
        loadingLabel={t.lookupInProgress}
        loading={loading}
        resultMessage={presentation?.announcement}
        onCancel={cancel}
        cancelLabel={t.cancelLookup}
        onSubmit={run}
      />

      {!loading && !error && !result && (
        <EmptyState
          icon={Network}
          title={t.dnsEmptyTitle}
          description={t.dnsEmptyDescription}
        />
      )}

      {loading && (
        <div className="flex flex-col gap-4" role="status" aria-busy="true">
          <span className="sr-only">{t.lookupInProgress}</span>
          <Skeleton className="h-20 rounded-lg" aria-hidden="true" />
          <Skeleton className="h-56 rounded-lg" aria-hidden="true" />
        </div>
      )}

      {error && (
        <ErrorPanel message={error} onRetry={retry} retryLabel={t.errorRetry} />
      )}

      {result && presentation && (
        <ResultPanel
          title={presentation.title}
          status={presentation.notes.length > 0 ? "warning" : "success"}
        >
          {presentation.notes.length > 0 && (
            <Alert variant="warning" role="note">
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>{t.dnsRecordNotes}</AlertTitle>
              <AlertDescription>
                <ul className="space-y-1">
                  {presentation.notes.map(({ label, message }) => (
                    <li key={label}>{label}: {message}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <div className="border-b pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t.resolvedAddresses}
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
              {result.addresses.length > 0 ? (
                result.addresses.map((address) => (
                  <li
                    key={`${address.address}-${address.family}`}
                    className="min-w-0 font-mono text-xs break-all text-foreground"
                  >
                    {address.address}
                    <span className="ms-1.5 text-muted-foreground">
                      IPv{address.family}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-sm text-muted-foreground">
                  {t.noAddressResult}
                </li>
              )}
            </ul>
          </div>

          {recordTypes.length > 0 && (
            <DnsTypeFilter
              types={["ALL", ...recordTypes]}
              label={t.dnsTableType}
              allLabel={ui.dnsTypeAll}
              selectedType={selectedType}
              onSelect={setSelectedType}
            />
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t.recordDetails}
            </p>
            {visibleRecords.length > 0 ? (
              <div
                key={selectedType}
                className="overflow-hidden rounded-lg border motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-(--motion-base)"
              >
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-24">{t.dnsTableType}</TableHead>
                      <TableHead>{t.dnsTableValue}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleRecords.map((record, index) => (
                      <TableRow key={`${record.type}-${index}`}>
                        <TableCell className="align-top">
                          <Badge variant="outline" className="font-mono">
                            {record.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs break-all whitespace-normal text-foreground">
                          {formatDnsRecordValue(record)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p
                key={selectedType}
                className="text-sm text-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--motion-base)"
              >
                {t.dnsNoRecords}
              </p>
            )}
          </div>

          {visibleRecords.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                aria-expanded={showRaw}
                aria-controls={showRaw ? "dns-raw-result" : undefined}
                onClick={() => setShowRaw((value) => !value)}
              >
                {showRaw ? t.dnsHideRaw : t.dnsShowRaw}
              </Button>
              {/* Copies exactly the records shown (current type filter). */}
              <CopyButton
                text={() => JSON.stringify(visibleRecords, null, 2)}
                copyKey={visibleRecords}
                label={t.copyRawOutput}
                copiedLabel={core.copiedToClipboard}
                failedLabel={core.copyFailed}
                showLabel
              />
            </div>
          )}

          {showRaw && (
            <pre
              id="dns-raw-result"
              className="tool-section-reveal max-h-96 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs text-foreground"
              tabIndex={0}
            >
              {JSON.stringify(visibleRecords, null, 2)}
            </pre>
          )}

        </ResultPanel>
      )}
    </div>
  );
}

function DnsTypeFilter({
  types,
  label,
  allLabel,
  selectedType,
  onSelect,
}: {
  types: string[];
  label: string;
  allLabel: string;
  selectedType: string;
  onSelect: (type: string) => void;
}) {
  const { containerRef, view, canAnimate, radius } =
    useSegmentHighlight(selectedType);

  return (
    <div ref={containerRef} className="relative isolate w-fit max-w-full">
      <span
        className="tool-segment-highlight"
        style={{
          transform: `translate3d(${view.box.x}px, ${view.box.y}px, 0)`,
          width: view.box.width,
          height: view.box.height,
          opacity: view.visible ? 1 : 0,
          borderRadius: radius || undefined,
        }}
        data-animate={canAnimate ? "true" : undefined}
        data-slide={view.slide ? "true" : undefined}
        aria-hidden
      />
      <ToggleGroup
        aria-label={label}
        type="single"
        value={selectedType}
        onValueChange={(value) => value && onSelect(value)}
        variant="outline"
        size="default"
        className="relative z-10 flex-wrap gap-0 border-0 bg-transparent p-0 shadow-none"
      >
        {types.map((type) => (
          <ToggleGroupItem
            key={type}
            value={type}
            className={cn(
              "relative z-10 font-mono transition-[color,background-color,box-shadow,border-color] duration-(--motion-base) ease-[var(--ease-smooth)]",
              view.visible &&
                "data-[state=on]:border-transparent data-[state=on]:bg-transparent data-[state=on]:text-foreground data-[state=on]:shadow-none",
            )}
          >
            {type === "ALL" ? allLabel : type}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
