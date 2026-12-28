import { discardResponseBody } from "@/lib/network/read-bounded-text";

import { createHash } from "node:crypto";
import { z } from "zod";
import { apiError, apiOk, apiValidationError } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { fetchWithRetry } from "@/lib/network/retry";
import { createAbortableSingleFlight } from "@/lib/single-flight";
import { createTtlCache } from "@/lib/ttl-cache";
import {
  AsnValidationError,
  mergeAsnProfile,
  normalizeAsnInput,
  normalizeIpinfoAsnPayload,
  normalizePeeringDbPayload,
  normalizeRipeStatPayload,
  dedupeAsnWarningDetails,
  formatAsnWarning,
  type AsnProfile,
  type AsnWarningDetail,
  type AsnSource,
  type IpinfoAsnData,
  type NormalizedAsn,
  type PeeringDbProfile,
  type RipeStatAsnData,
  type SourceCacheStatus,
  type SourceDiagnostic,
  type SourceStatus,
} from "@/lib/asn";

export const runtime = "nodejs";

const PROVIDER_TIMEOUT_MS = 6_000;
const PROVIDER_MAX_BYTES = 1_500_000;
const AGGREGATION_DEADLINE_MS = 2_000;
// RIPEstat is queried through three independent endpoints. asn-neighbours can
// take several seconds for large networks while RIPEstat's own cache is cold;
// stopping the sub-requests shortly before the aggregation deadline lets the
// endpoints that did answer (overview, prefixes) reach the profile instead of
// being discarded wholesale when the deadline wins the race.
const RIPESTAT_PARTIAL_DEADLINE_MS = AGGREGATION_DEADLINE_MS - 250;
const PROVIDER_CACHE_FRESH_MS = 60_000;
const PROVIDER_CACHE_STALE_MS = 5 * 60_000;
const PROVIDER_CACHE_MAX_ENTRIES = 256;
const PUBLIC_ASN_CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

const asnParamSchema = z.object({
  asn: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .transform((value, context) => {
      try {
        return normalizeAsnInput(value);
      } catch (error) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            error instanceof AsnValidationError
              ? error.message
              : "Use an AS-prefixed or numeric ASN, for example AS8881 or 8881.",
        });
        return z.NEVER;
      }
    }),
});

// Check the fields each RIPEstat endpoint supplies without walking its lists.
// The normalizer can still use partial payloads for the current response.
const ripeStatCacheEnvelope = z.object({ status: z.literal("ok").optional() });
const ripeStatCacheSchemas = {
  overview: ripeStatCacheEnvelope.extend({
    data: z.object({ holder: z.string().nullable() }),
  }),
  prefixes: ripeStatCacheEnvelope.extend({
    data: z.object({ prefixes: z.custom(Array.isArray) }),
  }),
  neighbours: ripeStatCacheEnvelope.extend({
    data: z.object({ neighbours: z.custom(Array.isArray) }),
  }),
};
const emptyPeeringDbResponse = z.object({ data: z.tuple([]) });

type ProviderErrorKind =
  | "timeout"
  | "network"
  | "response_too_large"
  | "invalid_json";

class ProviderFetchError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    /** Upstream HTTP status, when the failure was a response status. */
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderFetchError";
  }
}

type ProviderResult<TData, TStatus extends SourceStatus = SourceStatus> = {
  status: TStatus;
  data: TData | null;
  warnings: AsnWarningDetail[];
  incomplete?: boolean;
};

type TimedProviderResult<
  TData,
  TStatus extends SourceStatus = SourceStatus,
> = ProviderResult<TData, TStatus> & {
  diagnostic: SourceDiagnostic;
};

type IpinfoProviderResult = ProviderResult<IpinfoAsnData, SourceStatus>;
type PeeringDbProviderResult = ProviderResult<
  PeeringDbProfile,
  Exclude<SourceStatus, "not_configured">
>;
type RipeStatProviderResult = ProviderResult<
  RipeStatAsnData,
  Exclude<SourceStatus, "not_configured">
>;

// Entries live for the stale window; the fresh window is checked by age.
const providerCache = createTtlCache<ProviderResult<unknown, SourceStatus>>({
  ttlMs: PROVIDER_CACHE_STALE_MS,
  maxEntries: PROVIDER_CACHE_MAX_ENTRIES,
});

// Concurrent lookups of the same ASN share each provider's upstream request.
const providerFlights = createAbortableSingleFlight<ProviderResult<unknown, SourceStatus>>();

interface RouteContext {
  params: Promise<{
    asn: string;
  }>;
}

export async function GET(request: Request, context: RouteContext) {
  const limited = enforceRateLimit(request, "asn", {
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const params = await context.params;
  const parsedParams = asnParamSchema.safeParse(params);

  if (!parsedParams.success) {
    return apiValidationError(parsedParams.error);
  }

  const normalized = parsedParams.data.asn;
  const includeDiagnostics = hasSourceInfoFlag(request);
  const { ipinfoResult, peeringDbResult, ripeStatResult, sourceDiagnostics } =
    await fetchAggregatedAsn(normalized);

  const sources: AsnProfile["sources"] = {
    ipinfo: ipinfoResult.status,
    peeringdb: peeringDbResult.status,
    ripestat: ripeStatResult.status,
  };
  const warningDetails = dedupeAsnWarningDetails([
    ...ipinfoResult.warnings,
    ...peeringDbResult.warnings,
    ...ripeStatResult.warnings,
  ]);

  if (
    allAttemptedProvidersFailed(ipinfoResult, peeringDbResult, ripeStatResult)
  ) {
    return apiError(
      "upstream_error",
      "ASN data providers are currently unavailable.",
      502,
      {
        sources,
        warnings: warningDetails.map(formatAsnWarning),
        warningDetails,
        ...(includeDiagnostics ? { sourceDiagnostics } : {}),
      },
    );
  }

  const profile = mergeAsnProfile({
    normalized,
    ipinfo: ipinfoResult.data,
    peeringdb: peeringDbResult.data,
    ripestat: ripeStatResult.data,
    sources,
    warningDetails,
  });

  if (includeDiagnostics) {
    profile.sourceDiagnostics = sourceDiagnostics;
  }

  // Only public, complete profiles go to Vercel's CDN. The standard
  // no-store header still applies to clients and downstream caches.
  if (
    !includeDiagnostics &&
    profile.found &&
    (sources.ipinfo === "available" || sources.ipinfo === "not_configured") &&
    sources.peeringdb !== "error" &&
    !peeringDbResult.incomplete &&
    sources.ripestat === "available" &&
    !ripeStatResult.incomplete &&
    sourceDiagnostics.every(({ cache }) => cache !== "stale")
  ) {
    return apiOk(profile, {
      headers: { "Vercel-CDN-Cache-Control": PUBLIC_ASN_CACHE_CONTROL },
    });
  }

  return apiOk(profile);
}

async function fetchAggregatedAsn(normalized: NormalizedAsn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AGGREGATION_DEADLINE_MS);
  timer.unref?.();
  const token = process.env.IPINFO_TOKEN?.trim() || "";

  try {
    const [ipinfoResult, peeringDbResult, ripeStatResult] = await Promise.all([
      fetchProviderWithCache<IpinfoAsnData, SourceStatus>({
        source: "ipinfo",
        provider: "IPinfo",
        cacheKey: token ? `ipinfo:${hashToken(token)}:${normalized.asn}` : null,
        signal: controller.signal,
        fetcher: (signal) => fetchIpinfoAsn(normalized, signal, token),
      }),
      fetchProviderWithCache<
        PeeringDbProfile,
        Exclude<SourceStatus, "not_configured">
      >({
        source: "peeringdb",
        provider: "PeeringDB",
        cacheKey: `peeringdb:${normalized.asn}`,
        signal: controller.signal,
        fetcher: (signal) => fetchPeeringDbAsn(normalized, signal),
      }),
      fetchProviderWithCache<
        RipeStatAsnData,
        Exclude<SourceStatus, "not_configured">
      >({
        source: "ripestat",
        provider: "RIPEstat",
        cacheKey: `ripestat:${normalized.asn}`,
        signal: controller.signal,
        fetcher: (signal) => fetchRipeStatAsn(normalized, signal),
      }),
    ]);

    return {
      ipinfoResult,
      peeringDbResult,
      ripeStatResult,
      sourceDiagnostics: [
        ipinfoResult.diagnostic,
        peeringDbResult.diagnostic,
        ripeStatResult.diagnostic,
      ],
    };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function fetchIpinfoAsn(
  normalized: NormalizedAsn,
  signal: AbortSignal,
  token: string,
): Promise<IpinfoProviderResult> {
  if (!token) {
    return {
      status: "not_configured",
      data: null,
      warnings: [],
    };
  }

  try {
    const { response, json } = await fetchProviderJson(
      `https://ipinfo.io/${normalized.asn}/json?token=${encodeURIComponent(token)}`,
      {
        "user-agent": "ip-info-leunos-asn-check/1.0",
        accept: "application/json",
      },
      signal,
    );

    if ([401, 403, 404].includes(response.status)) {
      return {
        status: "unavailable",
        data: null,
        warnings: [{ code: "ipinfo_unavailable" }],
      };
    }

    if (!response.ok) {
      return {
        status: "error",
        data: null,
        warnings: [
          { code: "provider_http", provider: "IPinfo", status: response.status },
        ],
      };
    }

    const warnings: AsnWarningDetail[] = [];
    const data = normalizeIpinfoAsnPayload(json, warnings);

    if (!data) {
      return {
        status: "error",
        data: null,
        warnings: [{ code: "ipinfo_unexpected" }],
      };
    }

    return {
      status: "available",
      data,
      warnings,
    };
  } catch (error) {
    return {
      status: "error",
      data: null,
      warnings: [providerWarning("IPinfo", error)],
    };
  }
}

async function fetchRipeStatAsn(
  normalized: NormalizedAsn,
  signal: AbortSignal,
): Promise<RipeStatProviderResult> {
  const endpoints = [
    ["overview", `https://stat.ripe.net/data/as-overview/data.json?resource=${normalized.asn}`],
    ["prefixes", `https://stat.ripe.net/data/announced-prefixes/data.json?resource=${normalized.asn}`],
    ["neighbours", `https://stat.ripe.net/data/asn-neighbours/data.json?resource=${normalized.asn}`],
  ] as const;

  const endpointController = new AbortController();
  const endpointTimer = setTimeout(
    () => endpointController.abort(),
    RIPESTAT_PARTIAL_DEADLINE_MS,
  );
  endpointTimer.unref?.();
  const endpointSignal = AbortSignal.any([signal, endpointController.signal]);
  const entries = await Promise.allSettled(
    endpoints.map(async ([key, url]) => {
      // Raced against the endpoint deadline as well, so a transport that does
      // not honor the abort can never hold back the endpoints that answered.
      const { response, json } = await Promise.race([
        fetchProviderJson(
          url,
          {
            "user-agent": "ip-info-leunos-asn-check/1.0",
            accept: "application/json",
          },
          endpointSignal,
        ),
        rejectOnAbort(endpointSignal),
      ]);

      if (!response.ok) {
        throw new ProviderFetchError(
          "network",
          `RIPEstat ${key} returned HTTP ${response.status}.`,
          response.status,
        );
      }

      return [key, json] as const;
    }),
  ).finally(() => clearTimeout(endpointTimer));

  const payload: Parameters<typeof normalizeRipeStatPayload>[0] = {};
  const warnings: AsnWarningDetail[] = [];
  let incomplete = false;

  for (const entry of entries) {
    if (entry.status === "fulfilled") {
      const [key, value] = entry.value;
      payload[key] = value;
      incomplete ||= !ripeStatCacheSchemas[key].safeParse(value).success;
    } else {
      warnings.push(providerWarning("RIPEstat", entry.reason));
    }
  }

  const successfulRequests = Object.keys(payload).length;

  if (!successfulRequests) {
    return {
      status: "error",
      data: null,
      warnings,
    };
  }

  const data = normalizeRipeStatPayload(payload, warnings);

  if (!data) {
    return {
      status: "unavailable",
      data: null,
      warnings: [...warnings, { code: "ripe_no_data" }],
    };
  }

  return {
    status:
      successfulRequests === endpoints.length
        ? "available"
        : "unavailable",
    data,
    warnings,
    incomplete,
  };
}

async function fetchPeeringDbAsn(
  normalized: NormalizedAsn,
  signal: AbortSignal,
): Promise<PeeringDbProviderResult> {
  try {
    const { response, json } = await fetchProviderJson(
      `https://www.peeringdb.com/api/net?asn=${normalized.asnNumber}&depth=2`,
      {
        "user-agent": "ip-info-leunos-asn-check/1.0",
        accept: "application/json",
      },
      signal,
    );

    if (response.status === 404) {
      return {
        status: "unavailable",
        data: null,
        warnings: [{ code: "peeringdb_no_profile" }],
      };
    }

    if (!response.ok) {
      return {
        status: "error",
        data: null,
        warnings: [
          { code: "provider_http", provider: "PeeringDB", status: response.status },
        ],
      };
    }

    const warnings: AsnWarningDetail[] = [];
    const data = normalizePeeringDbPayload(
      json,
      warnings,
      normalized.asnNumber,
    );

    if (!data) {
      return {
        status: "unavailable",
        data: null,
        warnings: [{ code: "peeringdb_no_profile" }],
        incomplete: !emptyPeeringDbResponse.safeParse(json).success,
      };
    }

    return {
      status: "available",
      data,
      warnings,
    };
  } catch (error) {
    return {
      status: "error",
      data: null,
      warnings: [providerWarning("PeeringDB", error)],
    };
  }
}

async function fetchProviderWithCache<TData, TStatus extends SourceStatus>({
  source,
  provider,
  cacheKey,
  signal,
  fetcher,
}: {
  source: AsnSource;
  provider: string;
  cacheKey: string | null;
  signal: AbortSignal;
  fetcher: (signal: AbortSignal) => Promise<ProviderResult<TData, TStatus>>;
}): Promise<TimedProviderResult<TData, TStatus>> {
  const startedAt = Date.now();
  const cached = cacheKey
    ? (providerCache.peek(cacheKey) as
        | { value: ProviderResult<TData, TStatus>; storedAt: number }
        | undefined)
    : undefined;

  if (cached && Date.now() - cached.storedAt <= PROVIDER_CACHE_FRESH_MS) {
    return withDiagnostic(source, cached.value, "fresh", startedAt);
  }

  // The cache only holds entries inside the stale window.
  const stale = cached ?? null;
  const fetchFresh = (fetchSignal: AbortSignal) =>
    fetcher(fetchSignal).catch((error): ProviderResult<TData, TStatus> => {
      return {
        status: "error" as TStatus,
        data: null,
        warnings: [providerWarning(provider, error)],
      };
    });
  const flight = cacheKey ? providerFlights.acquire(cacheKey, fetchFresh) : null;
  const fetched = flight
    ? (flight.promise as Promise<ProviderResult<TData, TStatus>>)
    : fetchFresh(signal);
  let result: ProviderResult<TData, TStatus>;
  try {
    result = await Promise.race([
      fetched,
      waitForAbort<TData, TStatus>(signal, provider),
    ]);
  } finally {
    flight?.release();
  }

  if (result.status === "not_configured") {
    return withDiagnostic(source, result, "not_configured", startedAt);
  }

  if (cacheKey && result.status === "error" && stale) {
    const staleResult = {
      ...stale.value,
      warnings: dedupeAsnWarningDetails([
        ...stale.value.warnings,
        ...result.warnings,
        { code: "provider_stale", provider },
      ]),
    };
    return withDiagnostic(source, staleResult, "stale", startedAt);
  }

  if (cacheKey && isCacheableProviderResult(result)) {
    setProviderCache(cacheKey, result);
  }

  return withDiagnostic(source, result, "miss", startedAt);
}

async function fetchProviderJson(
  url: string,
  headers: HeadersInit,
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  const abortFromParent = () => controller.abort();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  timer.unref?.();

  try {
    if (signal?.aborted) {
      controller.abort();
    } else {
      signal?.addEventListener("abort", abortFromParent, { once: true });
    }

    // One retry fits inside the 2 s aggregation deadline: a transient 5xx or
    // reset from a provider should not fail the whole source. The final
    // response is returned as-is so callers can still report its status.
    const response = await fetchWithRetry(
      url,
      {
        cache: "no-store",
        signal: controller.signal,
        headers,
      },
      { maxAttempts: 2, signal: controller.signal, maxRetryAfterMs: 1_000 },
    );
    if (!response.ok) {
      // Callers only need the status for a failed provider; release the body.
      discardResponseBody(response);
      return { response, json: null };
    }
    const json = await readJsonWithLimit(response, PROVIDER_MAX_BYTES);
    return { response, json };
  } catch (error) {
    if (error instanceof ProviderFetchError) throw error;
    if ((error as Error).name === "AbortError") {
      throw new ProviderFetchError("timeout", "Provider request timed out.");
    }

    throw new ProviderFetchError(
      "network",
      (error as Error).message || "Provider request failed.",
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortFromParent);
  }
}

async function readJsonWithLimit(
  response: Response,
  maxBytes: number,
): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  const parsedLength = contentLength ? Number(contentLength) : 0;

  if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
    throw new ProviderFetchError(
      "response_too_large",
      "Provider response exceeded the size limit.",
    );
  }

  let text: string;

  if (!response.body) {
    text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new ProviderFetchError(
        "response_too_large",
        "Provider response exceeded the size limit.",
      );
    }
  } else {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        received += value.byteLength;
        if (received > maxBytes) {
          await reader.cancel();
          throw new ProviderFetchError(
            "response_too_large",
            "Provider response exceeded the size limit.",
          );
        }

        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder().decode(bytes);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderFetchError(
      "invalid_json",
      "Provider returned invalid JSON.",
    );
  }
}

/**
 * Failed results are never cached, and neither are partial results caused by a
 * timeout: RIPEstat usually answers a slow endpoint quickly once its own cache
 * is warm, so the next request should try again instead of being served the
 * incomplete profile for the whole fresh window.
 */
function isCacheableProviderResult(
  result: ProviderResult<unknown, SourceStatus>,
) {
  if (result.status === "error") return false;
  return !result.warnings.some((warning) => warning.code === "provider_timeout");
}

function setProviderCache<TData, TStatus extends SourceStatus>(
  key: string,
  result: ProviderResult<TData, TStatus>,
) {
  providerCache.set(key, {
    ...result,
    warnings: dedupeAsnWarningDetails(result.warnings),
  } as ProviderResult<unknown, SourceStatus>);
}

function rejectOnAbort(signal: AbortSignal): Promise<never> {
  const timeout = () =>
    new ProviderFetchError("timeout", "Provider request timed out.");
  if (signal.aborted) return Promise.reject(timeout());
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(timeout()), { once: true });
  });
}

function waitForAbort<TData, TStatus extends SourceStatus>(
  signal: AbortSignal,
  provider: string,
): Promise<ProviderResult<TData, TStatus>> {
  if (signal.aborted) {
    return Promise.resolve(providerTimeoutResult(provider));
  }

  return new Promise((resolve) => {
    signal.addEventListener(
      "abort",
      () => resolve(providerTimeoutResult(provider)),
      { once: true },
    );
  });
}

function providerTimeoutResult<TData, TStatus extends SourceStatus>(
  provider: string,
): ProviderResult<TData, TStatus> {
  return {
    status: "error" as TStatus,
    data: null,
    warnings: [
      providerWarning(
        provider,
        new ProviderFetchError("timeout", "Provider request timed out."),
      ),
    ],
  };
}

function withDiagnostic<TData, TStatus extends SourceStatus>(
  source: AsnSource,
  result: ProviderResult<TData, TStatus>,
  cache: SourceCacheStatus,
  startedAt: number,
): TimedProviderResult<TData, TStatus> {
  const warnings = dedupeAsnWarningDetails(result.warnings);

  return {
    ...result,
    warnings,
    diagnostic: {
      source,
      status: result.status,
      durationMs: Math.max(0, Date.now() - startedAt),
      cache,
      warnings: warnings.length,
    },
  };
}

function hasSourceInfoFlag(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  return searchParams.has("source-info") || searchParams.has("sourceInfo");
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex").slice(0, 16);
}

function allAttemptedProvidersFailed(
  ipinfoResult: IpinfoProviderResult,
  peeringDbResult: PeeringDbProviderResult,
  ripeStatResult: RipeStatProviderResult,
) {
  if (peeringDbResult.status !== "error" || ripeStatResult.status !== "error")
    return false;
  if (ipinfoResult.status === "not_configured") return true;
  return ipinfoResult.status === "error";
}

function providerWarning(
  provider: string,
  error: unknown,
): AsnWarningDetail {
  if (error instanceof ProviderFetchError) {
    if (typeof error.status === "number")
      return { code: "provider_http", provider, status: error.status };
    if (error.kind === "timeout") return { code: "provider_timeout", provider };
    if (error.kind === "response_too_large")
      return { code: "provider_too_large", provider };
    if (error.kind === "invalid_json")
      return { code: "provider_invalid_json", provider };
  }

  return { code: "provider_unavailable", provider };
}
