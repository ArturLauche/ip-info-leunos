"use client";

/**
 * ASN overview, read top to bottom: identity (ASN, organisation, registry
 * facts), then the four comparison metrics, then a quiet provenance strip.
 * Everything a user needs to understand an ASN within seconds sits in this
 * one card; the tabs below hold the detail.
 */

import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Building2,
  CircleCheck,
  Network,
  Route,
  Share2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { AsnProfile } from "@/lib/asn";
import { CopyButton } from "@/components/copy-button";
import { CountryFlag } from "@/components/country-flag";
import { Card } from "@/components/ui/card";
import { formatNumber, formatTemplate } from "@/lib/format";
import { useI18n } from "@/components/i18n-provider";
import type { Locale } from "@/lib/locale-config";
import type { ToolTranslation } from "@/lib/tool-i18n";
import { cn } from "@/lib/utils";
import {
  countryName,
  formatCount,
  hasRoutingSource,
  ipv4EquivalentBits,
  isCompleteProfile,
  knownTotal,
  networkTypeName,
  prefixTotal,
  registryName,
  routingTotal,
  splitHolderName,
} from "./helpers";
import { ExternalLink } from "./external-link";
import { SourceStatusList } from "./source-status";

// IPinfo reports allocation as an ISO date; show it in the visitor's locale
// while tolerating unexpected provider values.
function formatAllocated(value: string, locale: Locale) {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const date = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return trimmed;

  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

interface Fact {
  key: string;
  label: string;
  value: ReactNode;
}

function AsnIdentity({ result, t, locale }: { result: AsnProfile; t: ToolTranslation; locale: Locale }) {
  const { core: baseT } = useI18n();
  const { handle, organisation } = splitHolderName(result.name);

  const facts: Fact[] = [];
  if (result.country) {
    const code = result.country.trim().toUpperCase();
    facts.push({
      key: "country",
      label: t.asnLabelCountry,
      value: (
        <span className="inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <CountryFlag countryCode={code} className="@max-[12rem]/asn:hidden" />
          <span className="min-w-0 break-words">{countryName(code, locale)}</span>
          <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground">{code}</span>
        </span>
      ),
    });
  }
  if (result.type) {
    facts.push({ key: "type", label: t.asnLabelType, value: networkTypeName(result.type, t) });
  }
  if (result.registry) {
    facts.push({ key: "registry", label: t.asnLabelRegistry, value: registryName(result.registry) });
  }
  if (result.allocated) {
    facts.push({
      key: "allocated",
      label: t.asnLabelAllocated,
      value: <time dateTime={result.allocated}>{formatAllocated(result.allocated, locale)}</time>,
    });
  }
  if (result.domain) {
    facts.push({
      key: "domain",
      label: t.asnLabelDomain,
      value: (
        <ExternalLink href={`https://${result.domain}`} text={result.domain} />
      ),
    });
  }

  return (
    <div className="flex flex-col gap-4 p-4 @xl/asn:p-5">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-[0.8125rem] font-medium text-muted-foreground">
          {t.asnIdentityEyebrow}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <h2 className="min-w-0 font-mono text-base text-balance [overflow-wrap:anywhere] @min-[12rem]/asn:text-[1.375rem] leading-tight font-semibold tracking-tight text-foreground @xl/asn:text-3xl">
            {result.asn}
          </h2>
          <CopyButton
            text={result.asn}
            label={t.asnCopyAsn}
            copiedLabel={baseT.copiedToClipboard}
            failedLabel={baseT.copyFailed}
            className="size-9 pointer-coarse:size-[44px] pointer-coarse:min-h-[44px] pointer-coarse:min-w-[44px] [&_svg]:size-3.5"
          />
        </div>
        <p
          className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-base leading-snug font-medium text-foreground/90 @xl/asn:text-lg"
          title={handle ? result.name : undefined}
        >
          <span className={cn("min-w-0 break-words", !organisation && "text-muted-foreground")}>
            {organisation || t.asnUnnamed}
          </span>
          {handle && (
            <span className="font-mono text-xs font-medium tracking-wide break-all text-muted-foreground">
              {handle}
            </span>
          )}
        </p>
      </div>

      {facts.length > 0 && (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.25rem),1fr))] gap-3 border-t pt-3 [overflow-wrap:anywhere]">
          {facts.map((fact) => (
            <div
              key={fact.key}
              className={cn(
                "flex min-w-0 max-w-full flex-col gap-1",
                fact.key === "country" && "@max-sm/asn:col-span-full",
              )}
            >
              <dt className="text-xs font-medium text-muted-foreground">
                {fact.label}
              </dt>
              <dd className="text-sm font-medium text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

interface Metric {
  key: string;
  label: string;
  icon: LucideIcon;
  /** null renders as an em dash (data unavailable rather than zero). */
  value: number | null;
  caption: ReactNode;
}

function RelationSplit({ result, t, locale }: { result: AsnProfile; t: ToolTranslation; locale: Locale }) {
  const parts = [
    { key: "up", icon: ArrowUp, label: t.asnRelationUpstreams, value: result.upstreamsTotal },
    { key: "peer", icon: ArrowLeftRight, label: t.asnRelationPeers, value: result.peersTotal },
    { key: "down", icon: ArrowDown, label: t.asnRelationDownstreams, value: result.downstreamsTotal },
  ];

  return (
    <span className="inline-flex flex-wrap gap-x-2 gap-y-0.5">
      {parts.map((part) => (
        <span
          key={part.key}
          className="inline-flex items-center gap-0.5"
          title={`${part.label}: ${formatNumber(part.value, locale)}`}
        >
          <part.icon className="size-3 shrink-0 opacity-70" aria-hidden />
          <span className="sr-only">{part.label}</span>
          {formatNumber(part.value, locale)}
        </span>
      ))}
    </span>
  );
}

function AsnMetrics({ result, t, locale }: { result: AsnProfile; t: ToolTranslation; locale: Locale }) {
  // Prefixes and neighbours only come from IPinfo or RIPEstat. When neither
  // answered, a zero would claim "none announced" — show unavailable instead.
  const routingSourceAvailable = hasRoutingSource(result);
  const prefixes = prefixTotal(result);
  const neighbours = routingTotal(result);
  const bits = ipv4EquivalentBits(result.numIps);

  const metrics: Metric[] = [
    {
      key: "ips",
      label: t.asnMetricIpv4Addresses,
      icon: Network,
      value: result.numIps,
      caption:
        bits !== null
          ? formatTemplate(t.asnMetricIpv4Equivalent, { bits })
          : result.numIps === null
            ? result.sources.ipinfo === "not_configured"
              ? t.asnMetricRequiresIpinfo
              : t.asnMetricNotReported
            : null,
    },
    {
      key: "prefixes",
      label: t.asnPrefixes,
      icon: Route,
      value: knownTotal(result, prefixes),
      caption:
        prefixes > 0 ? (
          <>
            {formatNumber(result.prefixes4Total, locale)} {t.asnLabelIpv4}
            <span aria-hidden className="px-1 text-muted-foreground/50">
              ·
            </span>
            {formatNumber(result.prefixes6Total, locale)} {t.asnLabelIpv6}
          </>
        ) : routingSourceAvailable ? null : (
          t.asnMetricNotReported
        ),
    },
    {
      key: "neighbours",
      label: t.asnMetricRoutingNeighbours,
      icon: Share2,
      value: knownTotal(result, neighbours),
      caption:
        neighbours > 0 ? (
          <RelationSplit result={result} t={t} locale={locale} />
        ) : routingSourceAvailable ? null : (
          t.asnMetricNotReported
        ),
    },
    {
      key: "ix",
      label: t.asnMetricIxPresence,
      icon: Building2,
      value: result.peeringdb ? result.peeringdb.ixCount || 0 : null,
      caption: result.peeringdb
        ? formatCount(t.asnFacilityCount, result.peeringdb.facilityCount || 0, locale)
        : t.asnMetricNoPeeringDb,
    },
  ];

  return (
    <dl className="grid grid-cols-1 @min-[17rem]/asn:grid-cols-2 gap-px border-t bg-border @2xl/asn:grid-cols-4 [overflow-wrap:anywhere]">
      {metrics.map((metric) => {
        const missing = metric.value === null;
        const empty = metric.value === 0;
        return (
          // Each cell spans three subgrid rows (label, value, caption) so
          // values stay on one line across a band even when a label wraps.
          <div
            key={metric.key}
            className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1 bg-card px-4 py-3 @xl/asn:px-5"
          >
            <dt className="flex min-w-0 items-start gap-1.5 self-end text-xs font-medium text-muted-foreground">
              <metric.icon className="mt-px size-3.5 shrink-0 opacity-70 @max-[12rem]/asn:hidden" aria-hidden />
              <span className="min-w-0 break-words">{metric.label}</span>
            </dt>
            <dd
              className={cn(
                "text-lg leading-tight tracking-tight tabular-nums @xl/asn:text-xl",
                missing && "font-normal text-muted-foreground",
                empty && "font-medium text-foreground/60",
                !missing && !empty && "font-semibold text-foreground",
              )}
            >
              {missing ? "—" : formatNumber(metric.value, locale)}
            </dd>
            {metric.caption ? (
              <dd className="text-xs leading-snug text-muted-foreground tabular-nums">
                {metric.caption}
              </dd>
            ) : (
              <dd aria-hidden />
            )}
          </div>
        );
      })}
    </dl>
  );
}

function AsnProvenance({ result, t }: { result: AsnProfile; t: ToolTranslation }) {
  const complete = isCompleteProfile(result);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 bg-muted/30 px-4 py-2.5 text-xs @xl/asn:px-5">
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground/85">
        {complete ? (
          <CircleCheck className="size-3.5 text-success" aria-hidden />
        ) : (
          <TriangleAlert className="size-3.5 text-warning" aria-hidden />
        )}
        {complete ? t.asnCompleteData : t.asnPartialData}
      </span>
      <span aria-hidden className="hidden h-3.5 w-px bg-border @xl/asn:block" />
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        <span className="text-muted-foreground">{t.asnSourcesLabel}</span>
        <SourceStatusList sources={result.sources} t={t} />
      </div>
    </div>
  );
}

export function AsnSummaryCard({
  result,
  t,
  locale,
}: {
  result: AsnProfile;
  t: ToolTranslation;
  locale: Locale;
}) {
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <AsnIdentity result={result} t={t} locale={locale} />
      <AsnMetrics result={result} t={t} locale={locale} />
      <AsnProvenance result={result} t={t} />
    </Card>
  );
}
