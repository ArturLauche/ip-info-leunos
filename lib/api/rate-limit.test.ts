import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearRateLimitBucketsForTests,
  enforceRateLimit,
  getClientIp,
  MAX_BUCKETS,
} from "./rate-limit";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  clearRateLimitBucketsForTests();
});

function requestForIp(ip: string) {
  return new Request("https://example.test", {
    headers: { "cf-connecting-ip": ip },
  });
}

/** Unique IPv4s in 10.0.0.0/8 so a full map can be filled in tests. */
function ipAt(index: number) {
  return `10.${(index >> 16) & 255}.${(index >> 8) & 255}.${index & 255}`;
}

describe("rate limiting", () => {
  it("normalizes trusted proxy IP headers before building bucket keys", () => {
    expect(
      getClientIp(
        new Request("https://example.test", {
          headers: {
            "cf-connecting-ip": "[2001:db8::1]:443",
            "x-forwarded-for": "198.51.100.10",
          },
        }),
      ),
    ).toBe("2001:db8::1");

    expect(
      getClientIp(
        new Request("https://example.test", {
          headers: {
            forwarded: 'for="203.0.113.10:1234";proto=https',
          },
        }),
      ),
    ).toBe("203.0.113.10");
  });

  it("returns retry metadata when a bucket is exhausted", async () => {
    const routeKey = `test-${Date.now()}-${Math.random()}`;
    const request = new Request("https://example.test", {
      headers: { "cf-connecting-ip": "198.51.100.20" },
    });

    expect(enforceRateLimit(request, routeKey, { limit: 1, windowMs: 1_000 })).toBeNull();

    const limited = enforceRateLimit(request, routeKey, { limit: 1, windowMs: 1_000 });
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("retry-after")).toBeTruthy();
    expect(limited?.headers.get("x-ratelimit-limit")).toBe("1");
    expect(limited?.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(limited?.headers.get("cache-control")).toBe("no-store");
    await expect(limited?.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "rate_limited" },
    });
  });

  it("ignores spoofable forwarding headers when TRUSTED_PROXY_HEADERS=false", () => {
    vi.stubEnv("TRUSTED_PROXY_HEADERS", "false");

    const spoofed = new Request("https://example.test", {
      headers: {
        "cf-connecting-ip": "198.51.100.1",
        "x-forwarded-for": "198.51.100.2",
        forwarded: "for=198.51.100.3",
      },
    });
    expect(getClientIp(spoofed)).toBe("unknown");

    // Rotating the headers must not mint a fresh bucket: both requests share
    // the single "unknown" bucket and the second one is limited.
    const routeKey = `test-untrusted-${Date.now()}-${Math.random()}`;
    const first = new Request("https://example.test", {
      headers: { "cf-connecting-ip": "198.51.100.1" },
    });
    const second = new Request("https://example.test", {
      headers: { "cf-connecting-ip": "198.51.100.99" },
    });
    expect(enforceRateLimit(first, routeKey, { limit: 1, windowMs: 60_000 })).toBeNull();
    expect(enforceRateLimit(second, routeKey, { limit: 1, windowMs: 60_000 })?.status).toBe(429);
  });

  it("keeps trusting forwarding headers when TRUSTED_PROXY_HEADERS is unset or enabled", () => {
    vi.stubEnv("TRUSTED_PROXY_HEADERS", "");
    expect(
      getClientIp(
        new Request("https://example.test", { headers: { "cf-connecting-ip": "198.51.100.7" } }),
      ),
    ).toBe("198.51.100.7");

    vi.stubEnv("TRUSTED_PROXY_HEADERS", "true");
    expect(
      getClientIp(
        new Request("https://example.test", { headers: { "cf-connecting-ip": "198.51.100.8" } }),
      ),
    ).toBe("198.51.100.8");
  });

  it("keeps an incremented bucket from being evicted as the oldest entry", () => {
    const routeKey = `evict-increment-${Date.now()}-${Math.random()}`;
    const options = { limit: 2, windowMs: 60_000 };
    const active = requestForIp(ipAt(1));

    expect(enforceRateLimit(active, routeKey, options)).toBeNull();

    for (let index = 2; index <= MAX_BUCKETS; index += 1) {
      expect(enforceRateLimit(requestForIp(ipAt(index)), routeKey, options)).toBeNull();
    }

    // Incrementing must move the active bucket to the newest map position.
    expect(enforceRateLimit(active, routeKey, options)).toBeNull();
    expect(enforceRateLimit(requestForIp(ipAt(MAX_BUCKETS + 1)), routeKey, options)).toBeNull();

    // If the active bucket had been evicted, this request would start a fresh
    // counter and succeed instead of hitting the limit.
    expect(enforceRateLimit(active, routeKey, options)?.status).toBe(429);
  });

  it("keeps a reset bucket from being evicted as the oldest entry", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-25T12:00:00.000Z"));

    const routeKey = `evict-reset-${Date.now()}-${Math.random()}`;
    const active = requestForIp(ipAt(1));
    const filler = { limit: 2, windowMs: 60_000 };
    // Keep the first window under 1s so the expired bucket is still in the
    // map when it is reset: at MAX_BUCKETS a full sweep only runs after 1s.
    const expiredWindow = { limit: 1, windowMs: 500 };

    expect(enforceRateLimit(active, routeKey, expiredWindow)).toBeNull();

    for (let index = 2; index <= MAX_BUCKETS; index += 1) {
      expect(enforceRateLimit(requestForIp(ipAt(index)), routeKey, filler)).toBeNull();
    }

    vi.setSystemTime(new Date("2026-09-25T12:00:00.501Z"));

    // Reset with a long window so the 1s sweep throttle still applies and the
    // expired bucket stays in the map until the reset path reinserts it.
    expect(enforceRateLimit(active, routeKey, { limit: 1, windowMs: 60_000 })).toBeNull();
    expect(enforceRateLimit(requestForIp(ipAt(MAX_BUCKETS + 1)), routeKey, filler)).toBeNull();

    expect(
      enforceRateLimit(active, routeKey, { limit: 1, windowMs: 60_000 })?.status,
    ).toBe(429);
  });
});
