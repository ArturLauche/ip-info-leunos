import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { apiError, apiOk, apiValidationError } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  assertPublicTarget,
  isIpAddress,
  TargetValidationError,
} from "@/lib/network/target";
import { isCacheableDnsResult } from "@/lib/dns-cache";
import { createSingleFlight } from "@/lib/single-flight";
import { createTtlCache } from "@/lib/ttl-cache";
import { withTimeout } from "@/lib/async";
import {
  DNS_TIMEOUT_MESSAGE,
  dnsLookupErrorCode,
  type DnsLookupErrorCode,
} from "@/lib/dns-errors";

export const runtime = "nodejs";

const RECORD_TYPES = [
  "A",
  "AAAA",
  "CNAME",
  "MX",
  "NS",
  "TXT",
  "SOA",
  "SRV",
  "CAA",
] as const;
type RecordType = (typeof RECORD_TYPES)[number] | "PTR";

// Bounds each individual resolver call. The OS resolver can retry for tens
// of seconds on unresponsive nameservers; racing it keeps the route latency
// predictable while fast record types still return normally.
const RESOLVE_TIMEOUT_MS = 6_000;

const dnsQuerySchema = z.object({
  target: z.string().trim().min(1).max(253),
});

// Short server-side memo for repeated public DNS lookups. DNS answers are
// public data (no per-request identity), so caching by normalized hostname is
// safe. The response header stays no-store; this only avoids hammering the
// resolver with 10 parallel queries per repeat request.
const dnsCache = createTtlCache<unknown>({ ttlMs: 120_000, maxEntries: 512 });

// Concurrent lookups of one hostname share a single fan-out of resolver
// queries (up to ten per hostname) instead of each repeating it.
const dnsFlights = createSingleFlight<unknown>();

type DnsRecordValue =
  | string
  | number
  | boolean
  | null
  | DnsRecordValue[]
  | { [key: string]: DnsRecordValue };

interface DnsRecord {
  type: RecordType;
  value: DnsRecordValue;
}

interface ResolveResult {
  type: RecordType;
  records: DnsRecord[];
  error?: string;
  errorCode?: DnsLookupErrorCode;
}

function errorCode(error: unknown) {
  return (error as NodeJS.ErrnoException).code || (error as Error).message;
}

function raceResolveTimeout<T>(promise: Promise<T>): Promise<T> {
  return withTimeout(promise, RESOLVE_TIMEOUT_MS, () => new Error(DNS_TIMEOUT_MESSAGE));
}

async function resolveByType(
  hostname: string,
  type: (typeof RECORD_TYPES)[number],
): Promise<ResolveResult> {
  try {
    const resolved = await raceResolveTimeout(dns.resolve(hostname, type));
    const records = Array.isArray(resolved) ? resolved : [resolved];
    return {
      type,
      records: records.map((value) => ({
        type,
        value: value as DnsRecordValue,
      })),
    };
  } catch (error) {
    const code = errorCode(error);
    return {
      type,
      records: [],
      error: code,
      errorCode: dnsLookupErrorCode(code),
    };
  }
}

async function resolvePtr(ip: string): Promise<ResolveResult> {
  try {
    const names = await raceResolveTimeout(dns.reverse(ip));
    return {
      type: "PTR",
      records: names.map((value) => ({ type: "PTR" as const, value })),
    };
  } catch (error) {
    return { type: "PTR", records: [], error: errorCode(error) };
  }
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "dns", {
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const parsedQuery = dnsQuerySchema.safeParse({
    target: searchParams.get("target"),
  });

  if (!parsedQuery.success) {
    return apiValidationError(parsedQuery.error);
  }

  let hostname: string;
  let addresses: string[];

  try {
    const target = await assertPublicTarget(parsedQuery.data.target);
    hostname = target.hostname;
    addresses = target.addresses;
  } catch (error) {
    if (error instanceof TargetValidationError) {
      return apiError(error.code, error.message, error.status, error.details);
    }

    return apiError(
      "invalid_target",
      "Please provide a valid public domain or IP.",
      400,
    );
  }

  const cachedPayload = dnsCache.get(hostname);
  if (cachedPayload) {
    return apiOk(cachedPayload);
  }

  return apiOk(
    await dnsFlights.run(hostname, () => resolveDnsPayload(hostname, addresses)),
  );
}

async function resolveDnsPayload(
  hostname: string,
  addresses: string[],
): Promise<unknown> {
  // The address set validated by assertPublicTarget, displayed as-is instead
  // of re-resolving: the payload only ever shows addresses that passed the
  // public-target check.
  const payloadAddresses = addresses.map((address) => ({
    address,
    family: net.isIP(address),
  }));

  // IP targets only support reverse (PTR) lookups.
  if (isIpAddress(hostname)) {
    const ptrResult = await resolvePtr(hostname);

    // Stable negatives (no PTR record) are normal, not noteworthy — same
    // normalization as the hostname path, so clean PTR misses stay cacheable.
    const recordErrors =
      ptrResult.error &&
      ptrResult.error !== "ENOTFOUND" &&
      ptrResult.error !== "ENODATA"
        ? [
            {
              type: ptrResult.type,
              error: ptrResult.error,
              errorCode:
                ptrResult.errorCode ?? dnsLookupErrorCode(ptrResult.error),
            },
          ]
        : [];
    const payload = {
      target: hostname,
      addresses: payloadAddresses,
      records: ptrResult.records,
      lookupError: null,
      lookupErrorCode: null,
      recordErrors,
    };
    if (isCacheableDnsResult(null, recordErrors)) {
      dnsCache.set(hostname, payload);
    }
    return payload;
  }

  const recordsByType = await Promise.all(
    RECORD_TYPES.map((type) => resolveByType(hostname, type)),
  );

  const records = recordsByType.flatMap((entry) => entry.records);
  const recordErrors = recordsByType
    // A type without records (ENODATA/ENOTFOUND) is normal, not noteworthy.
    .filter(
      (entry) =>
        entry.error && entry.error !== "ENODATA" && entry.error !== "ENOTFOUND",
    )
    .map((entry) => ({
      type: entry.type,
      error: entry.error,
      errorCode: entry.errorCode ?? dnsLookupErrorCode(entry.error),
    }));
  const payload = {
    target: hostname,
    addresses: payloadAddresses,
    records,
    // Hostname resolution already succeeded inside assertPublicTarget; a
    // failure there answers 400 network_error before this payload is built.
    lookupError: null,
    lookupErrorCode: null,
    recordErrors,
  };
  if (isCacheableDnsResult(null, recordErrors)) {
    dnsCache.set(hostname, payload);
  }
  return payload;
}
