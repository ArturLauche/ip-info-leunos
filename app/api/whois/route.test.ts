import dns from "node:dns/promises";
import net from "node:net";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearRateLimitBucketsForTests } from "@/lib/api/rate-limit";
import * as targets from "@/lib/network/target";
import {
  clearWhoisCacheForTests,
  whoisServerAddressCache,
  whoisServerCacheKey,
} from "@/lib/whois-cache";
import { GET } from "./route";

afterEach(() => {
  clearWhoisCacheForTests();
  clearRateLimitBucketsForTests();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("GET /api/whois", () => {
  it("rejects missing target with a validation error", async () => {
    const response = await GET(new Request("http://localhost/api/whois"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("bad_request");
  });

  it("blocks localhost without opening a socket", async () => {
    const response = await GET(new Request("http://localhost/api/whois?target=localhost"));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("target_blocked");
  });

  it("blocks link-local metadata-style targets", async () => {
    const response = await GET(
      new Request("http://localhost/api/whois?target=169.254.169.254"),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("target_blocked");
  });

  it("pins both IANA and referral sockets while enabling fallback across validated IPs", async () => {
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "1.1.1.1", family: 4 }, { address: "1.0.0.1", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never);
    const replies = ["refer: whois.registry.example\r\n", "Registrar: Example Registry\r\n"];
    const connections: Array<{ port: number; host?: string; addresses: unknown }> = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          expect(options.autoSelectFamily).toBe(true);
          const lookup = vi.fn();
          options.lookup!(options.host!, { all: true }, lookup);
          expect(lookup.mock.calls[0][0]).toBeNull();
          connections.push({ port: options.port, host: options.host, addresses: lookup.mock.calls[0][1] });
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(replies.shift() ?? ""));
            socket.emit("close");
          });
          return socket;
        },
      });
      return socket as unknown as net.Socket;
    });

    const response = await GET(new Request("http://localhost/api/whois?target=example.com"));
    expect(connections).toEqual([
      { port: 43, host: "whois.iana.org", addresses: [{ address: "1.1.1.1", family: 4 }, { address: "1.0.0.1", family: 4 }] },
      { port: 43, host: "whois.registry.example", addresses: [{ address: "8.8.8.8", family: 4 }] },
    ]);
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(await response.json()).toMatchObject({ ok: true, data: { server: "whois.registry.example", summary: { registrar: "Example Registry" } } });
  });

  it("bounds all WHOIS address attempts with one six-second deadline", async () => {
    vi.useFakeTimers();
    vi.spyOn(dns, "lookup").mockResolvedValue([
      { address: "1.1.1.1", family: 4 }, { address: "1.0.0.1", family: 4 },
    ] as never);
    const socket = Object.assign(new EventEmitter(), { destroy: vi.fn(), connect: vi.fn(), write: vi.fn() });
    vi.spyOn(net, "Socket").mockImplementation(function () { return socket as unknown as net.Socket; });
    const rdap = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));
    const pending = GET(new Request("http://localhost/api/whois?target=example.com"));
    await vi.advanceTimersByTimeAsync(5999);
    expect(rdap).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await (await pending).json()).toMatchObject({ ok: true, data: { noteCode: "rdap_fallback" } });
    expect(socket.destroy).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the approved public HTTP policy for RDAP fallback and returns a note code", async () => {
    vi.spyOn(dns, "lookup").mockRejectedValue(new Error("WHOIS unavailable"));
    const rdap = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));
    const response = await GET(new Request("http://localhost/api/whois?target=example.com"));
    expect(rdap).toHaveBeenCalledWith("https://rdap.org/domain/example.com", expect.objectContaining({
      cache: "no-store", timeoutMs: 6000, maxRedirects: 3, maxContentLengthBytes: 256000,
      signal: expect.any(AbortSignal),
    }));
    expect(await response.json()).toMatchObject({ ok: true, data: { noteCode: "rdap_fallback", summary: { status: ["active"] } } });
  });

  it("uses the effective IPv4 address for mapped-IP RDAP fallback and cache hits", async () => {
    vi.spyOn(dns, "lookup").mockRejectedValue(new Error("WHOIS unavailable"));
    const rdap = vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));
    for (const target of ["::ffff:8.8.8.8", "8.8.8.8"]) {
      const response = await GET(new Request(`http://localhost/api/whois?target=${target}`));
      expect(await response.json()).toMatchObject({ ok: true, data: { target: "8.8.8.8" } });
    }
    expect(rdap).toHaveBeenCalledExactlyOnceWith("https://rdap.org/ip/8.8.8.8", expect.anything());
  });

  it("keeps the overall RDAP deadline active while consuming the body", async () => {
    vi.useFakeTimers();
    vi.spyOn(dns, "lookup").mockRejectedValue(new Error("WHOIS unavailable"));
    vi.spyOn(targets, "fetchPublicUrl").mockImplementation(async (_url, init) => new Response(new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")), { once: true });
      },
    })));
    const pending = GET(new Request("http://localhost/api/whois?target=example.com"));
    await vi.advanceTimersByTimeAsync(6000);
    const response = await pending;
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "network_error" } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("memoizes answers and reuses the IANA referral for other names under the TLD", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    const hosts: string[] = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          hosts.push(options.host!);
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    const first = await GET(new Request("http://localhost/api/whois?target=one.example"));
    const repeat = await GET(new Request("http://localhost/api/whois?target=one.example"));
    const sibling = await GET(new Request("http://localhost/api/whois?target=two.example"));

    expect(await repeat.json()).toEqual(await first.json());
    expect((await sibling.json()).data).toMatchObject({ target: "two.example", server: "whois.registry.example" });
    // IANA once (TLD referral cached), registry once per distinct name.
    expect(hosts).toEqual(["whois.iana.org", "whois.registry.example", "whois.registry.example"]);
  });

  it("forgets a cached referral when the referred server fails", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    let registryUp = true;
    const hosts: string[] = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          hosts.push(options.host!);
          queueMicrotask(() => {
            if (options.host !== "whois.iana.org" && !registryUp) {
              socket.emit("error", new Error("ECONNREFUSED"));
              return;
            }
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });
    vi.spyOn(targets, "fetchPublicUrl").mockRejectedValue(new Error("RDAP down"));

    await GET(new Request("http://localhost/api/whois?target=a.example"));
    registryUp = false;
    const failed = await GET(new Request("http://localhost/api/whois?target=b.example"));
    expect((await failed.json()).error.code).toBe("network_error");
    registryUp = true;
    await GET(new Request("http://localhost/api/whois?target=c.example"));

    expect(hosts).toEqual([
      "whois.iana.org", "whois.registry.example",
      "whois.registry.example", // b: cached referral, registry fails → evicted
      "whois.iana.org", "whois.registry.example", // c: asks IANA again
    ]);
  });

  it("reuses memoized server addresses for warm-TLD domain lookups", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    const connections: Array<{ host?: string; addresses: unknown }> = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          const lookup = vi.fn();
          options.lookup!(options.host!, { all: true }, lookup);
          connections.push({ host: options.host, addresses: lookup.mock.calls[0][1] });
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=one.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2); // cold memo: IANA + registry resolved

    const warm = await GET(new Request("http://localhost/api/whois?target=two.example"));
    expect((await warm.json()).data?.server).toBe("whois.registry.example");
    // Warm TLD referral and warm address memo: no resolution at all (was 1).
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(connections.map((connection) => connection.host)).toEqual([
      "whois.iana.org", "whois.registry.example", "whois.registry.example",
    ]);
    // The warm connection still pins the socket to the validated addresses.
    expect(connections[2]?.addresses).toEqual([{ address: "8.8.8.8", family: 4 }]);
  });

  it("re-resolves only servers missing from the memo for cold-TLD lookups", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    const referrals: Record<string, string> = {
      "one.example": "whois.registry.example",
      "two.other": "whois.registry.example",
      "three.third": "whois.third-registry.example",
    };
    const hosts: string[] = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      let query = "";
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(),
        write: vi.fn((data: string) => {
          query = data.trim();
        }),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          hosts.push(options.host!);
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? `refer: ${referrals[query] ?? "whois.registry.example"}\r\n`
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=one.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2); // cold memo: IANA + registry resolved

    await GET(new Request("http://localhost/api/whois?target=two.other"));
    // Cold TLD, but IANA and the shared registry server are memoized: 0 (was 2).
    expect(dns.lookup).toHaveBeenCalledTimes(2);

    await GET(new Request("http://localhost/api/whois?target=three.third"));
    // Cold TLD referring to a new server: only that server is resolved (was 2).
    expect(dns.lookup).toHaveBeenCalledTimes(3);
    expect(hosts).toEqual([
      "whois.iana.org", "whois.registry.example",
      "whois.iana.org", "whois.registry.example",
      "whois.iana.org", "whois.third-registry.example",
    ]);
  });

  it("reuses memoized IANA and registry addresses for repeated IP lookups", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    const hosts: string[] = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          hosts.push(options.host!);
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=8.8.8.8"));
    expect(dns.lookup).toHaveBeenCalledTimes(2); // cold memo: IANA + RIR server resolved

    await GET(new Request("http://localhost/api/whois?target=1.1.1.1"));
    await GET(new Request("http://localhost/api/whois?target=9.9.9.9"));
    // IP lookups still re-ask IANA over TCP (no TLD referral cache for IPs),
    // but the memoized addresses skip DNS entirely (was 2 resolutions per IP).
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(hosts).toEqual([
      "whois.iana.org", "whois.registry.example",
      "whois.iana.org", "whois.registry.example",
      "whois.iana.org", "whois.registry.example",
    ]);
  });

  it("evicts memoized server addresses when the socket connection fails", async () => {
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValue([{ address: "9.9.9.9", family: 4 }] as never);
    let registryUp = true;
    const connections: Array<{ host?: string; addresses: unknown }> = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          const lookup = vi.fn();
          options.lookup!(options.host!, { all: true }, lookup);
          connections.push({ host: options.host, addresses: lookup.mock.calls[0][1] });
          queueMicrotask(() => {
            if (options.host !== "whois.iana.org" && !registryUp) {
              socket.emit("error", new Error("ECONNREFUSED"));
              return;
            }
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));

    await GET(new Request("http://localhost/api/whois?target=a.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2); // warms the memo for both servers

    registryUp = false;
    const failed = await GET(new Request("http://localhost/api/whois?target=b.example"));
    expect(await failed.json()).toMatchObject({ ok: true, data: { noteCode: "rdap_fallback" } });
    expect(dns.lookup).toHaveBeenCalledTimes(2); // memo hit, nothing re-resolved yet

    registryUp = true;
    const recovered = await GET(new Request("http://localhost/api/whois?target=c.example"));
    expect((await recovered.json()).data?.server).toBe("whois.registry.example");
    // The refused connection evicted the memo: the registry is re-resolved.
    expect(dns.lookup).toHaveBeenCalledTimes(3);
    expect(connections.map((connection) => connection.host)).toEqual([
      "whois.iana.org", "whois.registry.example", // a: cold memo
      "whois.registry.example", // b: memoized address, connection refused
      "whois.iana.org", "whois.registry.example", // c: IANA memoized, registry re-resolved
    ]);
    expect(connections[4]?.addresses).toEqual([{ address: "9.9.9.9", family: 4 }]);
  });

  it("clears the server address memo via clearWhoisCacheForTests", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=one.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2);

    clearWhoisCacheForTests();

    await GET(new Request("http://localhost/api/whois?target=two.example"));
    // Memo cold again: IANA and the registry are re-resolved from scratch.
    expect(dns.lookup).toHaveBeenCalledTimes(4);
  });

  it("shares one cold address validation between concurrent lookups", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    const [first, second] = await Promise.all([
      GET(new Request("http://localhost/api/whois?target=one.example")),
      GET(new Request("http://localhost/api/whois?target=two.test")),
    ]);

    expect((await first.json()).data?.server).toBe("whois.registry.example");
    expect((await second.json()).data?.server).toBe("whois.registry.example");
    // Both lookups ran against a cold memo: one shared validation per server
    // (IANA + registry), not one per lookup, which would resolve four times.
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.size).toBe(2);
  });

  it("evicts memoized addresses when an accepted connection resets before any data", async () => {
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValue([{ address: "9.9.9.9", family: 4 }] as never);
    let registryMode: "up" | "reset" = "up";
    const connections: Array<{ host?: string; addresses: unknown }> = [];
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          const lookup = vi.fn();
          options.lookup!(options.host!, { all: true }, lookup);
          connections.push({ host: options.host, addresses: lookup.mock.calls[0][1] });
          queueMicrotask(() => {
            if (options.host !== "whois.iana.org" && registryMode === "reset") {
              callback();
              socket.emit("error", new Error("ECONNRESET"));
              return;
            }
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));

    await GET(new Request("http://localhost/api/whois?target=a.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2); // memo warm for both servers

    registryMode = "reset";
    const failed = await GET(new Request("http://localhost/api/whois?target=b.example"));
    expect(await failed.json()).toMatchObject({ ok: true, data: { noteCode: "rdap_fallback" } });
    // b connected with the memoized address (no re-resolve yet)…
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(connections[2]?.addresses).toEqual([{ address: "8.8.8.8", family: 4 }]);

    registryMode = "up";
    const recovered = await GET(new Request("http://localhost/api/whois?target=c.example"));
    expect((await recovered.json()).data?.server).toBe("whois.registry.example");
    // …the post-accept reset evicted the memo, so c re-resolves the registry.
    expect(dns.lookup).toHaveBeenCalledTimes(3);
    expect(connections.map((connection) => connection.host)).toEqual([
      "whois.iana.org", "whois.registry.example", // a: cold memo
      "whois.registry.example", // b: memoized address, accepted then reset
      "whois.iana.org", "whois.registry.example", // c: IANA memoized, registry re-resolved
    ]);
    expect(connections[4]?.addresses).toEqual([{ address: "9.9.9.9", family: 4 }]);
  });

  it("evicts memoized addresses when an accepted connection closes without data", async () => {
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValue([{ address: "9.9.9.9", family: 4 }] as never);
    let registrySilent = false;
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            if (options.host !== "whois.iana.org" && registrySilent) {
              socket.emit("close"); // accepted, then closed without a word
              return;
            }
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=a.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2);

    registrySilent = true;
    const empty = await GET(new Request("http://localhost/api/whois?target=b.example"));
    // A close without data still resolves (existing behavior), but the
    // exchange produced no response, so the memo entry is evicted.
    expect((await empty.json()).ok).toBe(true);
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.get("whois.registry.example")).toBeUndefined();

    registrySilent = false;
    await GET(new Request("http://localhost/api/whois?target=c.example"));
    // The next lookup re-resolves instead of reusing the stale address.
    expect(dns.lookup).toHaveBeenCalledTimes(3);
  });

  it("evicts memoized addresses when an accepted connection stays silent until the timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValue([{ address: "9.9.9.9", family: 4 }] as never);
    let registrySilent = false;
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            if (options.host !== "whois.iana.org" && registrySilent) return; // accepted, then silence
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });
    vi.spyOn(targets, "fetchPublicUrl").mockResolvedValue(Response.json({ status: ["active"] }));

    await GET(new Request("http://localhost/api/whois?target=a.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2);

    registrySilent = true;
    const pending = GET(new Request("http://localhost/api/whois?target=b.example"));
    await vi.advanceTimersByTimeAsync(6000);
    expect(await (await pending).json()).toMatchObject({ ok: true, data: { noteCode: "rdap_fallback" } });
    // b ran on the memoized address; the silent accept timed out with no bytes.
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.get("whois.registry.example")).toBeUndefined();

    registrySilent = false;
    const recovered = await GET(new Request("http://localhost/api/whois?target=c.example"));
    expect((await recovered.json()).data?.server).toBe("whois.registry.example");
    // The timeout evicted the memo: c re-resolves the registry.
    expect(dns.lookup).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps memoized addresses after a successful exchange", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([{ address: "8.8.8.8", family: 4 }] as never);
    vi.spyOn(net, "Socket").mockImplementation(function () {
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(), write: vi.fn(),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? "refer: whois.registry.example\r\n"
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    await GET(new Request("http://localhost/api/whois?target=one.example"));
    await GET(new Request("http://localhost/api/whois?target=two.example"));
    await GET(new Request("http://localhost/api/whois?target=three.example"));

    // Every exchange returned data: no eviction and no re-resolution.
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.size).toBe(2);
    expect(whoisServerAddressCache.get("whois.iana.org")).toBeDefined();
    expect(whoisServerAddressCache.get("whois.registry.example")).toBeDefined();
  });

  it("shares one memo entry and one eviction across referral spellings", async () => {
    vi.spyOn(dns, "lookup")
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }] as never)
      .mockResolvedValue([{ address: "9.9.9.9", family: 4 }] as never);
    const referrals: Record<string, string> = {
      "one.example": "whois.nic.io.",
      "two.test": "whois.nic.io",
      "three.test": "whois.nic.io",
      "four.test": "whois.nic.io",
    };
    let registrySilent = false;
    vi.spyOn(net, "Socket").mockImplementation(function () {
      let query = "";
      const socket = Object.assign(new EventEmitter(), {
        destroy: vi.fn(),
        write: vi.fn((data: string) => {
          query = data.trim();
        }),
        connect(options: net.TcpNetConnectOpts, callback: () => void) {
          queueMicrotask(() => {
            callback();
            if (options.host !== "whois.iana.org" && registrySilent) {
              socket.emit("close");
              return;
            }
            socket.emit("data", Buffer.from(options.host === "whois.iana.org"
              ? `refer: ${referrals[query] ?? "whois.nic.io"}\r\n`
              : "Registrar: Example Registry\r\n"));
            socket.emit("close");
          });
        },
      });
      return socket as unknown as net.Socket;
    });

    // The dotted referral spelling validates and memoizes the server…
    await GET(new Request("http://localhost/api/whois?target=one.example"));
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.size).toBe(2);
    expect(whoisServerAddressCache.get("whois.nic.io")).toBeDefined();

    // …and the plain spelling hits the same entry instead of resolving again.
    const second = await GET(new Request("http://localhost/api/whois?target=two.test"));
    expect((await second.json()).data?.server).toBe("whois.nic.io");
    expect(dns.lookup).toHaveBeenCalledTimes(2);
    expect(whoisServerAddressCache.size).toBe(2);

    // A failed probe under the plain spelling evicts the shared entry…
    registrySilent = true;
    await GET(new Request("http://localhost/api/whois?target=three.test"));
    expect(whoisServerAddressCache.get("whois.nic.io")).toBeUndefined();

    // …so the next lookup re-resolves, whichever spelling it arrives with.
    registrySilent = false;
    await GET(new Request("http://localhost/api/whois?target=four.test"));
    expect(dns.lookup).toHaveBeenCalledTimes(3);
  });
});

describe("whoisServerCacheKey", () => {
  it("maps referral spelling variants to one canonical key", () => {
    expect(whoisServerCacheKey("whois.nic.io")).toBe("whois.nic.io");
    expect(whoisServerCacheKey("Whois.NIC.IO")).toBe("whois.nic.io");
    expect(whoisServerCacheKey("whois.nic.io.")).toBe("whois.nic.io");
    expect(whoisServerCacheKey("whois.nic.io:43")).toBe("whois.nic.io");
    expect(whoisServerCacheKey("[2001:db8::43]")).toBe("2001:db8::43");
    expect(whoisServerCacheKey("[2001:db8::43]:43")).toBe("2001:db8::43");
    // A bare IPv6 literal keeps its colons.
    expect(whoisServerCacheKey("2001:db8::43")).toBe("2001:db8::43");
  });
});
