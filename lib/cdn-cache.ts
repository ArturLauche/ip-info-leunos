/**
 * Memo state for the CDN route. Lives outside the route module because
 * Next.js route files may only export request handlers and route config.
 */
import { createTtlCache } from "@/lib/ttl-cache";

export type CdnProbePayload = Record<string, unknown>;

// A reachable probe answer is stable for a short window, while the HTTP probe
// plus the CNAME/address resolution is the most expensive part of the route.
// Only successful, reachable outcomes are memoized: unreachable results and
// errors must re-probe on the next request so a transient failure never
// becomes sticky (same policy as the DNS route). The payload carries
// target-edge request identifiers (cf-ray, x-vercel-id, x-nf-request-id …)
// that can be up to the TTL old on a cache hit — cosmetic only, which is why
// the TTL stays short. Every request still validates its target with
// assertPublicUrl before this cache is consulted.
export const cdnCache = createTtlCache<CdnProbePayload>({
  ttlMs: 120_000,
  maxEntries: 256,
});

/** Test hook: clears memo state between cases. */
export function clearCdnCacheForTests() {
  cdnCache.clear();
}
