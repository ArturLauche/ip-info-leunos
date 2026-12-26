import dns from "node:dns/promises";
import http from "node:http";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as targets from "@/lib/network/target";
import { clearCdnCacheForTests } from "@/lib/cdn-cache";
import { GET } from "./route";

afterEach(() => {
  clearCdnCacheForTests();
  vi.restoreAllMocks();
});

describe("GET /api/cdn", () => {
  it("rejects missing target with a validation error", async () => {
    const response = await GET(new Request("http://localhost/api/cdn"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("bad_request");
  });

  it("blocks localhost URLs without fetching", async () => {
    const response = await GET(
      new Request("http://localhost/api/cdn?target=http%3A%2F%2Flocalhost%2F"),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(["invalid_target", "target_blocked"]).toContain(body.error.code);
  });

  it("blocks private-IP URLs", async () => {
    const response = await GET(
      new Request("http://localhost/api/cdn?target=http%3A%2F%2F192.168.0.1%2F"),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(["invalid_target", "target_blocked"]).toContain(body.error.code);
  });
});

describe("GET /api/cdn probing", () => {
  it("starts the HTTP probe without waiting for the DNS enrichment and shares concurrent probes", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
    let releaseCname!: () => void;
    vi.spyOn(dns, "resolveCname").mockImplementation(
      () => new Promise((_resolve, reject) => {
        releaseCname = () => reject(Object.assign(new Error("no cname"), { code: "ENODATA" }));
      }),
    );
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(
      new Response("ok", { status: 200, headers: { "cf-ray": "abc-FRA", server: "cloudflare" } }),
    );

    const pending = [
      GET(new Request("http://localhost/api/cdn?target=probe.example")),
      GET(new Request("http://localhost/api/cdn?target=probe.example")),
    ];
    await vi.waitFor(() => expect(fetchProbe).toHaveBeenCalledTimes(1));
    // The CNAME lookup is still pending while the probe already ran.
    releaseCname();
    const [first, second] = await Promise.all(pending);
    const body = await first.json();

    expect(body).toMatchObject({ ok: true, data: { reachable: true, usesCdn: true, detectedCdn: "Cloudflare" } });
    expect(await second.json()).toEqual(body);
    expect(fetchProbe).toHaveBeenCalledTimes(1);
  });

  it("returns an unreachable result when cancelling the response body fails", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
    vi.spyOn(dns, "resolveCname").mockRejectedValue(new Error("no cname"));
    const stream = new ReadableStream({
      cancel() { return Promise.reject(new Error("connection reset")); },
    });
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(new Response(stream, { status: 200 }));

    const response = await GET(new Request("http://localhost/api/cdn?target=cancel.example"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { reachable: false, reasonCode: "unreachable" },
    });
  });

  it("does not re-resolve A/AAAA records during a probe", async () => {
    const lookup = vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
    const resolveCname = vi.spyOn(dns, "resolveCname").mockRejectedValue(Object.assign(new Error("no cname"), { code: "ENODATA" }));
    const resolve4 = vi.spyOn(dns, "resolve4").mockResolvedValue(["93.184.215.14"]);
    const resolve6 = vi.spyOn(dns, "resolve6").mockRejectedValue(Object.assign(new Error("none"), { code: "ENODATA" }));
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(new Response("ok", { status: 200 }));

    const response = await GET(new Request("http://localhost/api/cdn?target=noresolve.example"));
    const body = await response.json();

    expect(body.ok).toBe(true);
    // Validation still resolves the target once; the probe must not re-resolve.
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(resolve4).not.toHaveBeenCalled();
    expect(resolve6).not.toHaveBeenCalled();
    expect(resolveCname).toHaveBeenCalled();
  });

  it("displays exactly the validated addresses as resolvedIps", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([
      { address: "93.184.215.14", family: 4 },
      { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
      { address: "93.184.215.14", family: 4 },
    ] as never);
    vi.spyOn(dns, "resolveCname").mockRejectedValue(Object.assign(new Error("no cname"), { code: "ENODATA" }));
    // 198.51.100.77 is in a blocked documentation range: a second resolution
    // pass must not leak it into the displayed addresses.
    vi.spyOn(dns, "resolve4").mockResolvedValue(["198.51.100.77"]);
    vi.spyOn(dns, "resolve6").mockResolvedValue([]);
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(new Response("ok", { status: 200 }));

    const response = await GET(new Request("http://localhost/api/cdn?target=validated.example"));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.resolvedIps).toEqual(["93.184.215.14", "2606:2800:220:1:248:1893:25c8:1946"]);
  });

  it("probes headers only, so an oversized declared body still returns a CDN result", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
    vi.spyOn(dns, "resolveCname").mockRejectedValue(Object.assign(new Error("no cname"), { code: "ENODATA" }));
    // The real fetchPublicUrl runs against a mocked transport: the target
    // declares a 2,000,000-byte body, over the probe's 1,000,000-byte cap.
    const message = Object.assign(new PassThrough(), {
      statusCode: 200,
      rawHeaders: ["content-length", "2000000", "server", "cloudflare", "cf-ray", "abc-FRA"],
    });
    const request = Object.assign(new EventEmitter(), {
      end: vi.fn(() => queueMicrotask(() => request.emit("response", message))),
      destroy: vi.fn(),
    });
    vi.spyOn(http, "request").mockImplementation((() => request) as unknown as typeof http.request);

    const response = await GET(new Request("http://localhost/api/cdn?target=http%3A%2F%2Foversized.example%2F"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      data: { reachable: true, status: 200, usesCdn: true, detectedCdn: "Cloudflare" },
    });
    expect(message.destroyed).toBe(true);
    expect(message.listenerCount("data")).toBe(0);
  });
});

describe("GET /api/cdn cache", () => {
  function mockPublicDns() {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
    vi.spyOn(dns, "resolveCname").mockRejectedValue(Object.assign(new Error("no cname"), { code: "ENODATA" }));
    vi.spyOn(dns, "resolve4").mockResolvedValue(["93.184.215.14"]);
    vi.spyOn(dns, "resolve6").mockRejectedValue(Object.assign(new Error("none"), { code: "ENODATA" }));
  }

  it("serves a sequential repeat from the memo after one upstream probe", async () => {
    mockPublicDns();
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(
      new Response("ok", { status: 200, headers: { "cf-ray": "abc-FRA", server: "cloudflare" } }),
    );

    const first = await GET(new Request("http://localhost/api/cdn?target=cached.example"));
    const second = await GET(new Request("http://localhost/api/cdn?target=cached.example"));
    const firstBody = await first.json();
    const secondBody = await second.json();

    expect(firstBody).toMatchObject({ ok: true, data: { reachable: true, detectedCdn: "Cloudflare" } });
    expect(secondBody).toEqual(firstBody);
    expect(fetchProbe).toHaveBeenCalledTimes(1);
  });

  it("still validates the target on every request, including cache hits", async () => {
    mockPublicDns();
    const assertPublic = vi.spyOn(targets, "assertPublicUrl");
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(
      new Response("ok", { status: 200, headers: { server: "cloudflare" } }),
    );

    await GET(new Request("http://localhost/api/cdn?target=guard.example"));
    await GET(new Request("http://localhost/api/cdn?target=guard.example"));

    // The SSRF guard runs before the cache lookup on both requests …
    expect(assertPublic).toHaveBeenCalledTimes(2);
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    // … while the expensive probe runs only once.
    expect(fetchProbe).toHaveBeenCalledTimes(1);
  });

  it("does not cache unreachable outcomes", async () => {
    mockPublicDns();
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockRejectedValue(new Error("connection reset"));

    const first = await GET(new Request("http://localhost/api/cdn?target=flappy.example"));
    const second = await GET(new Request("http://localhost/api/cdn?target=flappy.example"));

    expect(await first.json()).toMatchObject({ ok: true, data: { reachable: false, reasonCode: "unreachable" } });
    expect(await second.json()).toMatchObject({ ok: true, data: { reachable: false, reasonCode: "unreachable" } });
    expect(fetchProbe).toHaveBeenCalledTimes(2);
  });

  it("does not cache error outcomes", async () => {
    mockPublicDns();
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockRejectedValue(
      new targets.TargetValidationError("target_blocked", "Blocked by policy.", 403),
    );

    const first = await GET(new Request("http://localhost/api/cdn?target=error.example"));
    const second = await GET(new Request("http://localhost/api/cdn?target=error.example"));

    expect((await first.json()).error.code).toBe("target_blocked");
    expect((await second.json()).error.code).toBe("target_blocked");
    expect(fetchProbe).toHaveBeenCalledTimes(2);
  });

  it("clearCdnCacheForTests resets the memo", async () => {
    mockPublicDns();
    const fetchProbe = vi.spyOn(targets, "fetchPublicUrl").mockImplementation(
      async () => new Response("ok", { status: 200, headers: { server: "cloudflare" } }),
    );

    await GET(new Request("http://localhost/api/cdn?target=reset.example"));
    await GET(new Request("http://localhost/api/cdn?target=reset.example"));
    expect(fetchProbe).toHaveBeenCalledTimes(1);

    clearCdnCacheForTests();

    await GET(new Request("http://localhost/api/cdn?target=reset.example"));
    expect(fetchProbe).toHaveBeenCalledTimes(2);
  });
});
