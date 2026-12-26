/**
 * Memo state for the WHOIS route. Lives outside the route module because
 * Next.js route files may only export request handlers and route config.
 */
import { createSingleFlight } from "@/lib/single-flight";
import { createTtlCache } from "@/lib/ttl-cache";

export type WhoisPayload = Record<string, unknown> & { target: string; server: string };
export type WhoisOutcome =
  | { ok: true; payload: WhoisPayload }
  | { ok: false; details: { whois: string; rdap: string } };

/** A WHOIS server hostname with the address list validated for it. */
export type ValidatedWhoisServer = {
  hostname: string;
  addresses: string[];
};

// Registration data changes rarely, while registry WHOIS servers rate-limit
// aggressively per source IP. A short memo plus single-flight keeps repeated
// lookups of one name from spending the deployment's registry quota. Failures
// are never cached.
export const whoisCache = createTtlCache<WhoisPayload>({ ttlMs: 5 * 60_000, maxEntries: 256 });
export const whoisFlights = createSingleFlight<WhoisOutcome>();

// IANA refers every name under a TLD to the same registry WHOIS server, so the
// referral is cached per TLD and saves one IANA round trip per domain lookup.
// Only positive referrals are cached: IANA answers some reserved names
// (example.com …) itself, which is specific to the name, not the TLD.
export const tldReferralCache = createTtlCache<string>({
  ttlMs: 6 * 60 * 60_000,
  maxEntries: 512,
});

// WHOIS server hostnames are stable and not user-controlled (hardcoded IANA
// plus IANA-parsed referrals), so the validated address list is memoized per
// server hostname for the same 6 h as the TLD referral cache instead of being
// re-resolved on every connection. Sockets stay pinned to these addresses; a
// server that cannot be connected evicts its entry so the next attempt
// re-resolves instead of reusing a stale address until the TTL expires.
export const whoisServerAddressCache = createTtlCache<ValidatedWhoisServer>({
  ttlMs: 6 * 60 * 60_000,
  maxEntries: 64,
});

/** TLD key for the referral cache, or null for IP targets (referred per block). */
export function referralCacheKey(target: string, isIp: boolean) {
  return isIp ? null : target.slice(target.lastIndexOf(".") + 1);
}

/** Test hook: clears memo state between cases. */
export function clearWhoisCacheForTests() {
  whoisCache.clear();
  tldReferralCache.clear();
  whoisServerAddressCache.clear();
}
