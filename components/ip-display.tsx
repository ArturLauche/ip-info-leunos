"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/components/i18n-provider";
import type { Translation } from "@/lib/i18n";
import { getApiErrorMessage, isRetryableLookupError } from "@/lib/api/error-message";
import { AddressText } from "@/components/address-text";
import { CountryFlag } from "@/components/country-flag";
import { ErrorPanel } from "@/components/error-panel";
import { readApiResponse } from "@/lib/api/client";
import { fetchWithRetry } from "@/lib/network/retry";
import { BrowserFingerprint } from "@/components/browser-fingerprint";
import { CopyButton } from "@/components/copy-button";
import { LiveRegion } from "@/components/live-region";
import { normalizeAsnInput } from "@/lib/asn-id";
import { formatTemplate } from "@/lib/format";
import {
  discoverClientIp,
  resolveDisplayIps,
  shouldDiscoverClientIpv6,
  type ClientIpDiscoveryResult,
  type LocalIpCheck,
} from "@/lib/client-ip-discovery";
import {
  assessLocalProxyHints,
  isProxyHintProduct,
  mergeProxyHintAssessments,
  PROXY_HINT_PRODUCT_NAMES,
  type ConnectionType,
  type ProxyHintAssessment,
  type ProxyHintConfidence,
  type ProxyHintFixedLabel,
  type ProxyHintLabel,
} from "@/lib/connection-type";
import {
  buildFingerprintMaterial,
  collectBrowserDeviceHints,
  formatBrowserVersion,
  formatOsLabel,
  hashFingerprintMaterial,
  readUserAgentClientHints,
  resolveVisitorBrowserInfo,
  type DetectedBrowserInfo,
} from "@/lib/browser-info";
import {
  MapPin,
  Cable,
  Smartphone,
  Shield,
  ShieldAlert,
  Server,
  Network,
  ExternalLink,
  ChevronDown,
  AppWindow,
  MonitorSmartphone,
} from "lucide-react";

interface IpData {
  ipv4: string | null;
  ipv6: string | null;
  ipVersion: number;
  country: string;
  countryCode: string;
  region: string;
  regionName: string;
  city: string;
  zip: string;
  lat: number;
  lon: number;
  timezone: string;
  isp: string;
  org: string;
  as: string;
  asname: string;
  reverse: string;
  mobile: boolean;
  proxy: boolean;
  proxyType?: "tor" | "vpn" | "hosting-proxy" | "unknown";
  hosting: boolean;
  connectionType: ConnectionType;
  ipSources?: {
    ipv4?: string;
    ipv6?: string;
  };
  localIpChecks?: LocalIpCheck[];
  proxyHints?: ProxyHintAssessment;
}

interface IpDisplayProps {
  targetIp?: string;
  /**
   * The visitor's addresses as the server saw them in the request headers.
   * Rendered immediately (server HTML, no JS needed) while the metadata lookup
   * runs, so the page's main content does not wait for hydration plus an
   * upstream round trip. Ignored for explicit target lookups.
   */
  initialAddresses?: { ipv4: string | null; ipv6: string | null };
  /** Notifies the host tool (e.g. IpLookup) so its search form can spin. */
  onLoadingChange?: (loading: boolean) => void;
}

/** Duplicate the textual location visually, with no external tile requests. */
function LocationPlot({ lat, lon }: { lat?: number; lon?: number }) {
  // The local equirectangular mask covers 90° N to 60° S.
  // The provider uses (0, 0) for missing coordinates.
  const point =
    lat != null &&
    lon != null &&
    (lat !== 0 || lon !== 0) &&
    lat >= -60 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  return (
    <div className="app-ip-map hidden min-w-0 items-center pe-6 ps-2 py-4 md:flex" aria-hidden>
      <div className="ip-plot">
        {point && (
          <span
            className="ip-point"
            style={{ left: ((lon + 180) / 360) * 100 + "%", top: ((90 - lat) / 150) * 100 + "%" }}
          />
        )}
      </div>
    </div>
  );
}

/** Titled container for a group of label/value rows (Location, Network). */
function DetailCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="app-detail-card gap-0 overflow-hidden py-0">
      <div className="app-card-title flex items-center gap-2.5 border-b px-4 py-3">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <dl className="px-4">{children}</dl>
    </Card>
  );
}

function DetailCardSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="gap-0 overflow-hidden py-0" aria-hidden>
      <div className="flex h-[45px] items-center gap-2 border-b px-4">
        <Skeleton className="size-4" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="px-4">
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="flex h-10 justify-between items-center gap-4 border-b last:border-0"
          >
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** One label/value row inside a DetailCard, hairline-separated. */
function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="app-detail-row grid min-h-10 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-3 border-b border-border/70 py-2.5 last:border-b-0">
      <dt className="app-detail-label text-[0.8125rem] leading-5 [overflow-wrap:anywhere] text-muted-foreground">
        {label}
      </dt>
      <dd className="app-detail-value min-w-0 text-end text-[0.8125rem] leading-5 font-medium [overflow-wrap:anywhere] text-foreground">
        {children}
      </dd>
    </div>
  );
}

function getAsnHref(value: string) {
  const match = value.match(/\bAS\s*([0-9]+)\b/i);
  if (!match) return null;

  try {
    const normalized = normalizeAsnInput(`AS${match[1]}`);
    return `/asn/${normalized.asn}`;
  } catch {
    return null;
  }
}

const PROXY_HINT_BADGE_VARIANTS: Record<ProxyHintConfidence, "secondary" | "info" | "warning"> = {
  none: "secondary",
  low: "secondary",
  medium: "info",
  high: "warning",
};

function getProxyHintLabelPriority(label: ProxyHintLabel) {
  if (label.startsWith("product-header:")) return 100;
  if (["via-header", "proxy-header", "cache-header"].includes(label)) return 90;
  if (label.startsWith("product-signature:")) return 80;
  if (["gateway-signature", "socks-signature", "proxy-signature"].includes(label)) return 70;
  if (label === "forwarded-chain") return 60;
  if (["school-network", "enterprise-network"].includes(label)) return 50;
  return 40;
}

function formatProxyHintLabel(label: ProxyHintLabel, t: Translation) {
  const [kind, productId] = label.split(":", 2);
  if (
    (kind === "product-header" || kind === "product-signature") &&
    productId &&
    isProxyHintProduct(productId)
  ) {
    return formatTemplate(
      kind === "product-header" ? t.proxyHintProductHeader : t.proxyHintProductSignature,
      { product: PROXY_HINT_PRODUCT_NAMES[productId] },
    );
  }

  return t.proxyHintSignals[label as ProxyHintFixedLabel] || t.proxyHintSignals["proxy-signature"];
}

/** One "IPv4 / IPv6" hero row: the address with a copy action, or a fallback. */
function AddressRow({
  version,
  ip,
  fallback,
  t,
}: {
  version: 4 | 6;
  ip: string | null;
  fallback: ReactNode;
  t: Translation;
}) {
  return (
    <div className="app-ip-address-row flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="shrink-0 rounded-sm border bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground">
        IPv{version}
      </span>
      {ip ? (
        <div className="app-ip-value-row flex min-w-0 max-w-full items-center gap-1">
          <span
            translate="no"
            className={
              version === 4
                ? "app-ip-value min-w-0 font-mono text-[clamp(1.25rem,6vw,2rem)] leading-tight font-semibold tracking-[-0.045em] text-balance [overflow-wrap:anywhere]"
                : "app-ip-value min-w-0 font-mono text-sm font-medium tracking-tight text-balance [overflow-wrap:anywhere] sm:text-base"
            }
          >
            <AddressText value={ip} />
          </span>
          <CopyButton
            text={ip}
            label={`${t.copyIpLabel}: IPv${version}`}
            copiedLabel={t.copiedToClipboard}
            failedLabel={t.copyFailed}
            className="size-8 pointer-coarse:size-[44px] pointer-coarse:min-h-[44px] pointer-coarse:min-w-[44px]"
          />
        </div>
      ) : (
        fallback
      )}
    </div>
  );
}

/** What a finished lookup announces: which lookup it was, and the address it resolved to. */
export function describeIpLookup(
  ipv4: string | null,
  ipv6: string | null,
  isTargetLookup: boolean,
  t: Pick<Translation, "queriedIpAddress" | "yourIpAddresses">,
): string {
  const title = isTargetLookup ? t.queriedIpAddress : t.yourIpAddresses;
  const address = ipv4 ?? ipv6;
  return address ? `${title}: ${address}` : title;
}

/**
 * The announcer lives outside the content because the content swaps between a
 * skeleton, an error and the result: a live region only speaks reliably when it
 * stays mounted while its text changes.
 */
export function IpDisplay({ targetIp, initialAddresses, onLoadingChange }: IpDisplayProps) {
  const [announcement, setAnnouncement] = useState<string>();

  return (
    <>
      <LiveRegion>{announcement}</LiveRegion>
      <IpDisplayContent
        targetIp={targetIp}
        initialAddresses={targetIp ? undefined : initialAddresses}
        onLoadingChange={onLoadingChange}
        onAnnouncementChange={setAnnouncement}
      />
    </>
  );
}

function IpDisplayContent({
  targetIp,
  initialAddresses,
  onLoadingChange,
  onAnnouncementChange,
}: IpDisplayProps & {
  onAnnouncementChange: (announcement: string | undefined) => void;
}) {
  const [data, setData] = useState<IpData | null>(null);
  const [loading, setLoading] = useState(true);
  // Raw failure, mapped to a message during render so it follows the locale.
  const [thrownError, setThrownError] = useState<{ value: unknown } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [clientIpv6, setClientIpv6] = useState<ClientIpDiscoveryResult | null>(null);
  const [clientIpv4, setClientIpv4] = useState<ClientIpDiscoveryResult | null>(null);
  // Starts true so that when the /api/ip data arrives without an IPv6 address
  // the row keeps its skeleton instead of flashing "not available" for one
  // frame before the gated discovery below starts.
  const [ipv6Loading, setIpv6Loading] = useState(true);
  const [localProxyHints, setLocalProxyHints] = useState<ProxyHintAssessment | null>(null);
  const [visitorBrowser, setVisitorBrowser] = useState<DetectedBrowserInfo | null>(null);
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const [fingerprintReady, setFingerprintReady] = useState(false);
  const { locale, core: t, tool: toolT } = useI18n();
  // Ref-held so a new callback or catalog identity never re-triggers the fetch
  // effect; only a language switch (the API localizes place names) should.
  const onLoadingChangeRef = useRef(onLoadingChange);

  useEffect(() => {
    onLoadingChangeRef.current = onLoadingChange;
  }, [onLoadingChange]);

  const error = thrownError ? getApiErrorMessage(thrownError.value, toolT, t.ipInfoError) : null;

  const announcement =
    !loading && !error && data
      ? describeIpLookup(data.ipv4, data.ipv6, Boolean(targetIp), t)
      : undefined;

  useEffect(() => {
    onAnnouncementChange(announcement);
  }, [announcement, onAnnouncementChange]);

  useEffect(() => {
    const reportLoading = (value: boolean) => {
      setLoading(value);
      onLoadingChangeRef.current?.(value);
    };

    reportLoading(true);
    setThrownError(null);
    setData(null);

    const controller = new AbortController();
    const url = targetIp ? `/api/ip?ip=${encodeURIComponent(targetIp)}` : "/api/ip";

    fetchWithRetry(
      url,
      { signal: controller.signal },
      { signal: controller.signal, maxAttempts: 3, maxRetryAfterMs: 5_000 },
    )
      .then(readApiResponse<IpData>)
      .then((data) => {
        if (controller.signal.aborted) return;
        setData(data);
        reportLoading(false);
      })
      .catch((cause: unknown) => {
        // Ignore the abort triggered when targetIp changes mid-flight so a
        // stale response can never overwrite a newer lookup.
        if (controller.signal.aborted) return;
        setThrownError({ value: cause });
        reportLoading(false);
      });

    return () => controller.abort();
  }, [targetIp, locale, retryNonce]);

  // Mount-scoped guard for the IPv6 discovery: the effect below re-runs when
  // the /api/ip data changes (locale switch, retry), but the third-party
  // request fires at most once per mount and is aborted only on unmount or
  // when the view switches to an explicit target.
  const ipv6DiscoveryRef = useRef<{ started: boolean; controller: AbortController | null }>({
    started: false,
    controller: null,
  });

  useEffect(() => {
    const discovery = ipv6DiscoveryRef.current;
    // Aborting on unmount stops third-party requests after navigation.
    return () => discovery.controller?.abort();
  }, []);

  useEffect(() => {
    if (targetIp) {
      // The IPv6 discovery belongs to the visitor view only; clear its state
      // so it cannot stay pending if the same component later shows a target.
      ipv6DiscoveryRef.current.controller?.abort();
      ipv6DiscoveryRef.current.controller = null;
      setIpv6Loading(false);
      setClientIpv6(null);
      return;
    }

    // Wait for the /api/ip answer: when it already contains an IPv6 address,
    // resolveDisplayIps() discards the discovery result, so the third-party
    // request would be pure waste.
    if (loading || error || !data) return;
    if (ipv6DiscoveryRef.current.started || !shouldDiscoverClientIpv6(data)) return;

    ipv6DiscoveryRef.current.started = true;
    const controller = new AbortController();
    ipv6DiscoveryRef.current.controller = controller;
    setIpv6Loading(true);
    setClientIpv6(null);

    discoverClientIp({ preferredVersion: 6, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setClientIpv6(result);
      setIpv6Loading(false);
    });
  }, [data, error, loading, targetIp]);

  useEffect(() => {
    if (targetIp || loading || error || !data) return;

    const displayIps = resolveDisplayIps(data);
    if (displayIps.ipv4) {
      setClientIpv4(null);
      return;
    }

    const controller = new AbortController();
    discoverClientIp({ preferredVersion: 4, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setClientIpv4(result);
    });

    return () => controller.abort();
  }, [data, error, loading, targetIp]);

  useEffect(() => {
    setLocalProxyHints(null);
    setVisitorBrowser(null);
    setFingerprint(null);
    setFingerprintReady(false);
    if (targetIp || loading || error || !data) return;

    const now = new Date();
    const deviceHints = collectBrowserDeviceHints(now);
    if (!deviceHints) {
      setVisitorBrowser({
        browserName: null,
        browserMajorVersion: null,
        browserFullVersion: null,
        osName: null,
        osVersion: null,
        deviceType: null,
        timeZone: null,
      });
      setFingerprintReady(true);
      return;
    }

    setLocalProxyHints(assessLocalProxyHints(data, deviceHints, now));

    let active = true;
    void (async () => {
      const uaHints = await readUserAgentClientHints();
      if (!active) return;

      const info = resolveVisitorBrowserInfo(targetIp, deviceHints, uaHints);
      if (!info) return;

      setVisitorBrowser(info);
      const hash = await hashFingerprintMaterial(buildFingerprintMaterial(deviceHints, info));
      if (!active) return;
      setFingerprint(hash);
      setFingerprintReady(true);
    })();

    return () => {
      active = false;
    };
  }, [data, error, loading, targetIp]);

  const addressTitle = targetIp ? t.queriedIpAddress : t.yourIpAddresses;
  const heroGrid =
    "app-ip-hero-grid grid min-h-48 grid-cols-1 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]";
  const addressBlock = "app-ip-hero-main @container/ip-hero flex min-w-0 flex-col justify-center gap-3 p-4 sm:p-6";
  const detailsGrid = "app-ip-details-grid grid grid-cols-1 gap-4 md:grid-cols-2";

  if (loading) {
    return (
      <div className="flex w-full flex-col gap-4" role="status" aria-busy="true">
        <span className="sr-only">{toolT.lookupInProgress}</span>
        <Card className="gap-0 overflow-hidden p-0">
          <div className={heroGrid}>
            <div className={addressBlock}>
              <h2 className="text-sm font-medium text-muted-foreground">{addressTitle}</h2>
              <AddressRow
                version={4}
                ip={initialAddresses?.ipv4 ?? null}
                fallback={<Skeleton className="h-10 w-44 max-w-full" />}
                t={t}
              />
              <AddressRow
                version={6}
                ip={initialAddresses?.ipv6 ?? null}
                fallback={<Skeleton className="h-8 w-48 max-w-full" />}
                t={t}
              />
              <Skeleton className="h-5 w-32" />
            </div>
            <LocationPlot />
          </div>
          <div className="flex items-center justify-between gap-4 border-t px-4 py-3 sm:px-6">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-8 w-36" />
          </div>
        </Card>
        <div className={detailsGrid}>
          {Array.from({ length: targetIp ? 2 : 4 }, (_, card) => (
            <DetailCardSkeleton key={card} rows={card < 2 ? 6 : 4} />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorPanel
        message={error || t.ipInfoError}
        onRetry={
          isRetryableLookupError(thrownError?.value)
            ? () => setRetryNonce((nonce) => nonce + 1)
            : undefined
        }
        retryLabel={toolT.errorRetry}
      />
    );
  }

  const ConnectionIcon = data.mobile
    ? Smartphone
    : data.proxy
      ? Shield
      : data.hosting
        ? Server
        : Cable;

  const flags: string[] = [];
  if (data.mobile) flags.push(t.mobileFlag);
  if (data.proxy) {
    const proxyLabel =
      data.proxyType === "tor"
        ? "Tor"
        : data.proxyType === "vpn"
          ? "VPN"
          : data.proxyType === "hosting-proxy"
            ? "Proxy"
            : t.proxyFlag;
    flags.push(proxyLabel);
  }
  if (data.hosting) flags.push(t.hostingFlag);

  const displayIps = resolveDisplayIps(data, clientIpv4, clientIpv6);
  const displayIpv4 = displayIps.ipv4?.ip || null;
  const displayIpv6 = displayIps.ipv6?.ip || null;
  const asnHref = getAsnHref(data.as);
  const connectionTypeLabel = t.connectionTypes[data.connectionType] ?? t.unknown;
  const reputationIp = displayIpv4 || displayIpv6;
  const displayedProxyHints = targetIp
    ? null
    : mergeProxyHintAssessments(data.proxyHints, localProxyHints);
  const displayedProxyHintLabels = displayedProxyHints?.detected
    ? [...displayedProxyHints.labels]
        .sort((left, right) => getProxyHintLabelPriority(right) - getProxyHintLabelPriority(left))
        .slice(0, 3)
        .map((label) => formatProxyHintLabel(label, t))
    : [];
  const orUnknown = (value: string) => value || t.unknown;
  const hasCoordinates =
    Number.isFinite(data.lat) &&
    Number.isFinite(data.lon) &&
    Math.abs(data.lat) <= 90 &&
    Math.abs(data.lon) <= 180 &&
    (data.lat !== 0 || data.lon !== 0);
  const locationSummary = [data.city, data.country].filter(Boolean).join(", ");

  return (
    <div className="flex w-full flex-col gap-4">
      <Card className="app-ip-card gap-0 overflow-hidden p-0">
        <div className={heroGrid}>
          <div className={addressBlock}>
            <h2 className="text-sm font-medium text-muted-foreground">{addressTitle}</h2>
            <AddressRow
              version={4}
              ip={displayIpv4}
              fallback={<span className="text-sm text-muted-foreground">{t.notAvailable}</span>}
              t={t}
            />
            <AddressRow
              version={6}
              ip={displayIpv6}
              fallback={
                !targetIp && ipv6Loading ? (
                  <Skeleton className="h-5 w-48 max-w-full" />
                ) : (
                  <span className="text-sm text-muted-foreground">{t.notAvailable}</span>
                )
              }
              t={t}
            />

            {locationSummary && (
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin aria-hidden className="size-4 shrink-0 @max-[14rem]/ip-hero:hidden" />
                <CountryFlag countryCode={data.countryCode} className="@max-[12rem]/ip-hero:hidden" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{locationSummary}</span>
              </p>
            )}
          </div>

          <LocationPlot lat={data.lat} lon={data.lon} />
        </div>

        <div className="app-ip-hero-summary flex flex-wrap items-center justify-between gap-3 border-t bg-muted/45 px-4 py-3 sm:px-6">
          <div className="app-ip-connection-row flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.8125rem]">
            <ConnectionIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">{t.detectedConnectionType}</span>
            <span className="app-ip-connection-label font-medium">{connectionTypeLabel}</span>
            {flags.map((flag) => (
              <Badge key={flag} variant="secondary">
                {flag}
              </Badge>
            ))}
          </div>
          {reputationIp && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-auto min-h-8 max-w-full whitespace-normal pointer-coarse:min-h-[44px]"
            >
              <Link href={`/reputation?ip=${encodeURIComponent(reputationIp)}`}>
                <ShieldAlert aria-hidden />
                {t.checkReputation}
              </Link>
            </Button>
          )}
        </div>
      </Card>

      {displayedProxyHints?.detected && (
        <details className="group rounded-lg border bg-card text-[0.8125rem]">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg px-4 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <ShieldAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
            <span className="font-medium">{t.additionalProxyHint}</span>
            <Badge variant={PROXY_HINT_BADGE_VARIANTS[displayedProxyHints.confidence]}>
              {t.proxyHintConfidence}: {t.proxyHintConfidenceLevels[displayedProxyHints.confidence]}
            </Badge>
            <ChevronDown
              aria-hidden
              className="ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="border-t px-4 py-3 text-muted-foreground">
            <p>{t.possibleLocalProxy}</p>
            {displayedProxyHintLabels.length > 0 && (
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground/80">{t.proxyHintReasons}:</span>{" "}
                {displayedProxyHintLabels.join(", ")}
              </p>
            )}
            <p className="mt-1.5 text-xs leading-relaxed">{t.proxyHintDisclaimer}</p>
          </div>
        </details>
      )}

      <div className={detailsGrid}>
        <DetailCard icon={MapPin} title={t.location}>
          <DetailRow label={t.city}>{orUnknown(data.city)}</DetailRow>
          <DetailRow label={t.region}>{orUnknown(data.regionName)}</DetailRow>
          <DetailRow label={t.country}>
            <span className="inline-flex items-center gap-1.5">
              <CountryFlag countryCode={data.countryCode} />
              {orUnknown(data.country)}
            </span>
          </DetailRow>
          {data.zip && (
            <DetailRow label={t.postalCode}>
              <span className="font-mono">{data.zip}</span>
            </DetailRow>
          )}
          {hasCoordinates && (
            <DetailRow label={t.coordinates}>
              <span className="font-mono">
                {data.lat.toFixed(4)}, {data.lon.toFixed(4)}
              </span>
            </DetailRow>
          )}
          <DetailRow label={t.timezone}>{orUnknown(data.timezone)}</DetailRow>
        </DetailCard>

        <DetailCard icon={Network} title={t.networkSection}>
          <DetailRow label={t.isp}>{orUnknown(data.isp)}</DetailRow>
          <DetailRow label={t.organization}>{orUnknown(data.org)}</DetailRow>
          <DetailRow label={t.asNumber}>
            {asnHref ? (
              <Link
                href={asnHref}
                className="inline-flex max-w-full items-center justify-end gap-1 font-mono text-foreground decoration-muted-foreground underline-offset-4 hover:underline"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{data.as}</span>
                <ExternalLink className="size-3.5 shrink-0 rtl:rotate-180" />
              </Link>
            ) : (
              <span className="font-mono">{orUnknown(data.as)}</span>
            )}
          </DetailRow>
          {data.reverse && (
            <DetailRow label={t.reverseDns}>
              <span className="font-mono break-all">{data.reverse}</span>
            </DetailRow>
          )}
        </DetailCard>

        {!targetIp &&
          (visitorBrowser ? (
            <>
              <DetailCard icon={AppWindow} title={t.browserSection}>
                <DetailRow label={t.browserName}>
                  {orUnknown(visitorBrowser.browserName ?? "")}
                </DetailRow>
                <DetailRow label={t.browserVersion}>
                  {orUnknown(formatBrowserVersion(visitorBrowser) ?? "")}
                </DetailRow>
                <BrowserFingerprint value={fingerprint} ready={fingerprintReady} />
              </DetailCard>

              <DetailCard icon={MonitorSmartphone} title={t.deviceSection}>
                <DetailRow label={t.operatingSystem}>
                  {orUnknown(formatOsLabel(visitorBrowser) ?? "")}
                </DetailRow>
                <DetailRow label={t.deviceType}>
                  {visitorBrowser.deviceType ? t.deviceTypes[visitorBrowser.deviceType] : t.unknown}
                </DetailRow>
                <DetailRow label={t.browserTimezone}>
                  {orUnknown(visitorBrowser.timeZone ?? "")}
                </DetailRow>
              </DetailCard>
            </>
          ) : (
            <>
              <DetailCardSkeleton />
              <DetailCardSkeleton />
            </>
          ))}
      </div>
    </div>
  );
}
