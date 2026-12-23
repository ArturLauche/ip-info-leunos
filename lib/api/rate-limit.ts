import { apiError } from "@/lib/api/response";
import net from "node:net";

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();
export const MAX_BUCKETS = 10_000;
let lastSweepAt = 0;

/**
 * Trust boundary: `cf-connecting-ip` / `true-client-ip` / `x-real-ip` and the
 * RFC 7239 `forwarded` / `x-forwarded-for` headers are only trustworthy behind
 * a CDN/proxy that strips client-supplied values (Vercel, Cloudflare). On
 * direct exposure an attacker can rotate these headers to mint a fresh bucket
 * per request and bypass every per-IP limit, so deployments without a trusted
 * proxy in front must set `TRUSTED_PROXY_HEADERS=false`: all requests then
 * share the single "unknown" bucket (a global limit — the safe failure mode).
 * Unset keeps the existing behavior for CDN-fronted deployments. In-memory
 * buckets additionally don't share across instances.
 */
export function forwardingHeadersTrusted(): boolean {
  const raw = process.env.TRUSTED_PROXY_HEADERS?.trim().toLowerCase();
  if (!raw) return true;
  return !["0", "false", "no", "off"].includes(raw);
}

export function getClientIp(request: Request) {
  if (!forwardingHeadersTrusted()) return "unknown";

  const directHeaders = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("true-client-ip"),
    request.headers.get("x-real-ip"),
  ];

  for (const value of directHeaders) {
    const normalized = normalizeIpHeader(value);
    if (normalized) return normalized;
  }

  const forwarded = getForwardedFor(request.headers.get("forwarded"));
  if (forwarded) return forwarded;

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    for (const entry of forwardedFor.split(",")) {
      const normalized = normalizeIpHeader(entry);
      if (normalized) return normalized;
    }
  }

  return "unknown";
}

export function enforceRateLimit(
  request: Request,
  routeKey: string,
  options: { limit?: number; windowMs?: number } = {},
) {
  const limit = options.limit ?? 30;
  const windowMs = options.windowMs ?? 60_000;
  const now = Date.now();
  sweepExpiredBuckets(now, windowMs);

  const key = `${routeKey}:${getClientIp(request)}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    // Delete before set so the refreshed bucket moves to the newest position;
    // otherwise it keeps its original insertion order and can be evicted as
    // "oldest" while still active, resetting its counter.
    buckets.delete(key);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    trimOldestBuckets();
    return null;
  }

  current.count += 1;
  buckets.delete(key);
  buckets.set(key, current);

  if (current.count <= limit) {
    return null;
  }

  const retryAfterSeconds = Math.ceil((current.resetAt - now) / 1000);
  const response = apiError(
    "rate_limited",
    "Too many requests. Please wait before trying again.",
    429,
    { retryAfterSeconds },
  );

  response.headers.set("retry-after", String(retryAfterSeconds));
  response.headers.set("x-ratelimit-limit", String(limit));
  response.headers.set("x-ratelimit-remaining", "0");
  response.headers.set("x-ratelimit-reset", String(Math.ceil(current.resetAt / 1000)));

  return response;
}

function getForwardedFor(header: string | null) {
  if (!header) return null;

  for (const part of header.split(",")) {
    const match = part.match(/(?:^|;)\s*for=(?:"?)([^;"]+)/i);
    const normalized = normalizeIpHeader(match?.[1] || null);
    if (normalized) return normalized;
  }

  return null;
}

function normalizeIpHeader(value: string | null | undefined) {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 128 || trimmed.toLowerCase() === "unknown") {
    return null;
  }

  const withoutQuotes = trimmed.replace(/^"|"$/g, "");
  const directIp = withoutQuotes.split("%", 1)[0];
  if (net.isIP(directIp)) return directIp;

  const withoutPort = withoutQuotes.startsWith("[")
    ? withoutQuotes.replace(/^\[([^\]]+)\](?::\d+)?$/, "$1")
    : withoutQuotes.replace(/:\d+$/, "");
  const withoutZone = withoutPort.split("%", 1)[0];

  return net.isIP(withoutZone) ? withoutZone : null;
}

function sweepExpiredBuckets(now: number, windowMs: number) {
  // Under the cap, expire buckets once per window. At the cap, trimOldestBuckets
  // enforces the bound on every insert, so a full-table sweep is only needed
  // periodically; scanning the whole map on every request would be O(n) per hit.
  if (now - lastSweepAt < windowMs && (buckets.size < MAX_BUCKETS || now - lastSweepAt < 1_000)) {
    return;
  }

  lastSweepAt = now;

  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }

  trimOldestBuckets();
}

function trimOldestBuckets() {
  while (buckets.size > MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) return;
    buckets.delete(oldestKey);
  }
}

export function clearRateLimitBucketsForTests() {
  buckets.clear();
  lastSweepAt = 0;
}
