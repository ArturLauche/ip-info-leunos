import { describe, expect, it, vi } from "vitest";
import {
  discoverClientIp,
  getIpVersion,
  resolveDisplayIps,
  shouldDiscoverClientIpv6,
  type IpDisplayInput,
} from "./client-ip-discovery";

function jsonResponse(body: unknown, ok = true) {
  return new Response(JSON.stringify(body), {
    status: ok ? 200 : 500,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(body: string, ok = true) {
  return new Response(body, { status: ok ? 200 : 500 });
}

describe("client IP discovery", () => {
  it("uses ipify first when it returns a valid preferred IP", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ip: "2001:db8::1" }));

    await expect(
      discoverClientIp({ preferredVersion: 6, fetchImpl }),
    ).resolves.toEqual({ ip: "2001:db8::1", version: 6, source: "ipify" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("falls back to AWS Check IP when ipify fails", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "missing ip" }))
      .mockResolvedValueOnce(textResponse("203.0.113.2\n"));

    await expect(
      discoverClientIp({ preferredVersion: 4, fetchImpl }),
    ).resolves.toEqual({ ip: "203.0.113.2", version: 4, source: "aws-check-ip" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("never asks the IPv4-only AWS endpoint for an IPv6 address", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ip: "203.0.113.9" }));

    await expect(discoverClientIp({ preferredVersion: 6, fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("ipify.org"),
      expect.anything(),
    );
  });

  it("sends no referrer to the third-party services", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ip: "203.0.113.4" }));

    await discoverClientIp({ fetchImpl });

    expect(fetchImpl).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ referrerPolicy: "no-referrer", cache: "no-store" }),
    );
  });

  it("returns null when all providers fail or return invalid values", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ ip: "not-an-ip" }))
      .mockResolvedValueOnce(textResponse("also-not-an-ip"));

    await expect(discoverClientIp({ fetchImpl })).resolves.toBeNull();
  });

  it("validates plausible IPv4 and IPv6 values", () => {
    expect(getIpVersion("203.0.113.7")).toBe(4);
    expect(getIpVersion("2001:db8::7")).toBe(6);
    expect(getIpVersion("::ffff:203.0.113.7")).toBe(6);
    expect(getIpVersion("::")).toBe(6);
    expect(getIpVersion("::ffff:999.0.0.1")).toBeNull();
    expect(getIpVersion("999.0.0.1")).toBeNull();
    expect(getIpVersion("example.com")).toBeNull();
  });

  it("cancels the body of a failed provider response before trying the next one", async () => {
    const cancel = vi.fn();
    const failedBody = new ReadableStream({
      cancel() {
        cancel();
      },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(failedBody, { status: 503 }))
      .mockResolvedValueOnce(textResponse("203.0.113.8"));

    await expect(discoverClientIp({ fetchImpl })).resolves.toMatchObject({
      ip: "203.0.113.8",
    });
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
  });
});

describe("display IP fallback order", () => {
  const baseData: IpDisplayInput = { ipv4: null, ipv6: null };

  it("keeps the primary IPv4 result when present", () => {
    const display = resolveDisplayIps({
      ...baseData,
      ipv4: "198.51.100.10",
      localIpChecks: [{ ip: "198.51.100.11", source: "x-real-ip", version: 4 }],
    });

    expect(display.ipv4).toEqual({
      ip: "198.51.100.10",
      source: "api-ip-primary",
      isFallback: false,
    });
  });

  it("uses local IPv4 checks before external provider fallbacks", () => {
    const display = resolveDisplayIps(
      {
        ...baseData,
        localIpChecks: [{ ip: "198.51.100.12", source: "x-forwarded-for[1]", version: 4 }],
      },
      { ip: "198.51.100.13", version: 4, source: "aws-check-ip" },
    );

    expect(display.ipv4).toEqual({
      ip: "198.51.100.12",
      source: "x-forwarded-for[1]",
      isFallback: true,
    });
  });

  it("uses a valid external IPv4 only when no primary or local IPv4 exists", () => {
    const display = resolveDisplayIps(
      baseData,
      { ip: "198.51.100.14", version: 4, source: "aws-check-ip" },
    );

    expect(display.ipv4).toEqual({
      ip: "198.51.100.14",
      source: "aws-check-ip",
      isFallback: true,
    });
  });

  it("keeps the primary IPv6 result when present", () => {
    const display = resolveDisplayIps(
      { ...baseData, ipv6: "2001:db8::10" },
      null,
      { ip: "2001:db8::14", version: 6, source: "ipify" },
    );

    expect(display.ipv6).toEqual({
      ip: "2001:db8::10",
      source: "api-ip-primary",
      isFallback: false,
    });
  });

  it("uses a valid external IPv6 only when no primary IPv6 exists", () => {
    const display = resolveDisplayIps(baseData, null, {
      ip: "2001:db8::14",
      version: 6,
      source: "ipify",
    });

    expect(display.ipv6).toEqual({
      ip: "2001:db8::14",
      source: "ipify",
      isFallback: true,
    });
  });

  it("returns no IPv6 when neither the API nor an external provider has one", () => {
    expect(resolveDisplayIps(baseData).ipv6).toBeNull();
  });
});

describe("shouldDiscoverClientIpv6", () => {
  it("returns false while the /api/ip data is still loading", () => {
    expect(shouldDiscoverClientIpv6(null)).toBe(false);
  });

  it("returns false when the API already returned an IPv6 address", () => {
    expect(shouldDiscoverClientIpv6({ ipv4: "203.0.113.7", ipv6: "2001:db8::7" })).toBe(false);
  });

  it("returns true when the API data has no IPv6 address", () => {
    expect(shouldDiscoverClientIpv6({ ipv4: "203.0.113.7", ipv6: null })).toBe(true);
    expect(shouldDiscoverClientIpv6({ ipv4: null, ipv6: null })).toBe(true);
  });

  it("treats an invalid IPv6 value in the API data as absent", () => {
    expect(shouldDiscoverClientIpv6({ ipv4: "203.0.113.7", ipv6: "not-an-ip" })).toBe(true);
  });
});

describe("discoverClientIp cancellation", () => {
  it("aborts the in-flight provider request and skips the rest", async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    const fetchImpl = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      seen.push(String(url));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
        queueMicrotask(() => controller.abort());
      });
    }) as unknown as typeof fetch;

    await expect(
      discoverClientIp({ preferredVersion: 4, fetchImpl, signal: controller.signal }),
    ).resolves.toBeNull();
    expect(seen).toHaveLength(1);
  });
});
