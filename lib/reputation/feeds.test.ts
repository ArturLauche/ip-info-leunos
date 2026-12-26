import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearFeedStateForTests,
  isInRange,
  matchDrop,
  matchFeodo,
  parseCidr,
  parseDropLines,
  parseFeodoPayload,
  setFeedStateForTests,
  type DropEntry,
  type FeodoEntry,
} from "./feeds";

const DROP_V4_SAMPLE = [
  "; Spamhaus DROP List 2026/09/02",
  ...Array.from({ length: 12 }, (_, index) =>
    JSON.stringify({ cidr: `1.${index}.0.0/16`, sblid: `SBL${400000 + index}`, rir: "ripencc" }),
  ),
  JSON.stringify({ cidr: "2001:678:254::/48", sblid: "SBL697648", rir: "ripencc" }),
].join("\n");

const DROP_V6_SAMPLE = [
  ...Array.from({ length: 10 }, (_, index) =>
    JSON.stringify({ cidr: `2001:678:${(0x250 + index).toString(16)}::/48`, sblid: `SBL${500000 + index}`, rir: "ripencc" }),
  ),
  JSON.stringify({ cidr: "1.2.3.0/24", sblid: "SBL1", rir: "ripencc" }),
].join("\n");

function dropEntry(cidr: string): DropEntry {
  const range = parseCidr(cidr);
  if (!range) throw new Error(`invalid cidr: ${cidr}`);
  return { range, sblid: null, cidr };
}

afterEach(() => {
  clearFeedStateForTests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("feed payload parsing", () => {
  it("parses Feodo Tracker JSON entries into normalized form", () => {
    const entries = parseFeodoPayload([
      {
        ip_address: "50.16.16.211",
        port: 443,
        status: "online",
        hostname: "ec2-50-16-16-211.compute-1.amazonaws.com",
        as_number: 14618,
        as_name: "AMAZON-AES",
        country: "US",
        first_seen: "2025-12-30 13:56:31",
        last_online: "2026-09-01",
        malware: "QakBot",
      },
      { ip_address: "162.243.103.246", status: "offline", malware: "Emotet", first_seen: "2022-06-04 21:24:53", last_online: "2026-03-07" },
    ]);

    expect(entries).toEqual([
      {
        ip: "50.16.16.211",
        status: "online",
        malware: "QakBot",
        firstSeen: "2025-12-30T13:56:31.000Z",
        lastOnline: "2026-09-01T00:00:00.000Z",
      },
      expect.objectContaining({ ip: "162.243.103.246", status: "offline", malware: "Emotet" }),
    ]);
  });

  it("rejects malformed Feodo payloads", () => {
    expect(parseFeodoPayload({ not: "an array" })).toBeNull();
    expect(parseFeodoPayload([{ no_ip: true }])).toBeNull();
  });

  it("parses Spamhaus DROP NDJSON and filters by address family", () => {
    const v4 = parseDropLines(DROP_V4_SAMPLE, 4);
    expect(v4).not.toBeNull();
    expect(v4).toHaveLength(12);
    expect(v4?.every((entry) => entry.range.width === 32)).toBe(true);

    const v6 = parseDropLines(DROP_V6_SAMPLE, 6);
    expect(v6).not.toBeNull();
    expect(v6).toHaveLength(10);
    expect(v6?.every((entry) => entry.range.width === 128)).toBe(true);
  });

  it("treats a too-small DROP result as a failed download", () => {
    expect(parseDropLines(JSON.stringify({ cidr: "1.2.3.0/24", sblid: "SBL1" }), 4)).toBeNull();
    expect(parseDropLines("", 4)).toBeNull();
  });
});

describe("CIDR matching", () => {
  it("matches IPv4 ranges on network bits", () => {
    const range = parseCidr("1.10.16.0/20");
    expect(range).not.toBeNull();
    expect(isInRange(0x010a1005n, range!)).toBe(true);
    expect(isInRange(0x010a2001n, range!)).toBe(false);
  });

  it("matches IPv6 ranges on the high prefix bits", () => {
    const range = parseCidr("2001:678:254::/48");
    expect(isInRange(0x20010678025400000000000000000001n, range!)).toBe(true);
    expect(isInRange(0x20010678025500000000000000000001n, range!)).toBe(false);
  });

  it("rejects invalid CIDRs", () => {
    expect(parseCidr("1.2.3.4")).toBeNull();
    expect(parseCidr("1.2.3.0/33")).toBeNull();
    expect(parseCidr("nope/24")).toBeNull();
  });
});

describe("feed matching", () => {
  it("matches an active Feodo C2 with critical weight", async () => {
    const entries = new Map<string, FeodoEntry>([
      ["50.16.16.211", { ip: "50.16.16.211", status: "online", malware: "QakBot", firstSeen: "2025-12-30T13:56:31.000Z", lastOnline: "2026-09-02T00:00:00.000Z" }],
    ]);
    setFeedStateForTests("feodo", entries, Date.now());

    const result = await matchFeodo("50.16.16.211", Date.parse("2026-09-02T12:00:00.000Z"));
    expect(result.status).toBe("matched");
    expect(result.evidence[0]).toEqual(
      expect.objectContaining({
        category: "botnet",
        reason: "feodo_c2_online",
        weight: 65,
        confidence: 95,
        malwareFamily: "QakBot",
        detailKey: "c2Status",
        detailValue: "online",
      }),
    );

    const clean = await matchFeodo("203.0.113.9", Date.parse("2026-09-02T12:00:00.000Z"));
    expect(clean.status).toBe("clean");
  });

  it("reduces the weight for offline Feodo C2 servers", async () => {
    setFeedStateForTests(
      "feodo",
      new Map([["162.243.103.246", { ip: "162.243.103.246", status: "offline", malware: "Emotet", firstSeen: null, lastOnline: "2026-08-20T00:00:00.000Z" }]]),
      Date.now(),
    );

    const result = await matchFeodo("162.243.103.246", Date.parse("2026-09-02T12:00:00.000Z"));
    expect(result.evidence[0]).toEqual(
      expect.objectContaining({ reason: "feodo_c2_offline", weight: 50, freshness: 0.85 }),
    );
  });

  it("matches DROP netblocks locally for IPv4 and IPv6", async () => {
    setFeedStateForTests("dropv4", [dropEntry("185.93.88.0/22")], Date.now());
    setFeedStateForTests("dropv6", [dropEntry("2a01:4f8::/32")], Date.now());

    const v4 = await matchDrop("185.93.89.118", 4);
    expect(v4.status).toBe("matched");
    expect(v4.evidence[0]).toEqual(
      expect.objectContaining({
        category: "malware",
        reason: "drop",
        weight: 65,
        detail: "Network: 185.93.88.0/22",
        detailKey: "network",
        detailValue: "185.93.88.0/22",
      }),
    );

    const v6 = await matchDrop("2a01:4f8:1:2::3", 6);
    expect(v6.status).toBe("matched");

    const noMatch = await matchDrop("203.0.113.9", 4);
    expect(noMatch.status).toBe("clean");
  });

  it("cancels a chunked feed at its byte limit before waiting for EOF", async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    const response = new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("é".repeat(1_500_001)));
      },
      cancel,
    }));
    vi.stubGlobal("fetch", vi.fn(async () => response));
    await expect(matchFeodo("8.8.8.8", Date.now())).resolves.toMatchObject({ status: "unavailable" });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("falls back to stale feed data when a refresh fails", async () => {
    setFeedStateForTests(
      "feodo",
      new Map([
        ["50.16.16.211", { ip: "50.16.16.211", status: "online", malware: "QakBot", firstSeen: null, lastOnline: null }],
      ]),
      Date.now() - 2 * 60 * 60_000,
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("service unavailable", { status: 503 })),
    );

    const result = await matchFeodo("50.16.16.211", Date.now());
    expect(result.status).toBe("matched");
  });

  it("reports unavailable when no feed data can be loaded", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("service unavailable", { status: 503 })),
    );

    const feodoPromise = matchFeodo("50.16.16.211", Date.now());
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5_000);
    const feodo = await feodoPromise;
    expect(feodo.status).toBe("unavailable");

    const dropPromise = matchDrop("185.93.89.118", 4);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5_000);
    const drop = await dropPromise;
    expect(drop.status).toBe("unavailable");
  });
});

describe("feed revalidation", () => {
  const T0 = Date.parse("2026-09-02T12:00:00.000Z");
  const FEODO_BODY = JSON.stringify([{ ip_address: "50.16.16.211", status: "online", malware: "QakBot" }]);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockNow(startMs: number) {
    const clock = { now: startMs };
    vi.spyOn(Date, "now").mockImplementation(() => clock.now);
    return clock;
  }

  function feodoEntries(): Map<string, FeodoEntry> {
    return new Map([
      [
        "50.16.16.211",
        { ip: "50.16.16.211", status: "online", malware: "QakBot", firstSeen: null, lastOnline: null },
      ],
    ]);
  }

  function stubFetch(impl: (url: unknown, init?: RequestInit) => Promise<Response>) {
    const fetchMock = vi.fn(impl);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function requestHeaders(fetchMock: ReturnType<typeof stubFetch>, call = 0): Headers {
    return new Headers((fetchMock.mock.calls[call][1] as RequestInit).headers);
  }

  /** A 304 whose body throws if anything tries to read it. */
  function notModifiedResponse(headers: Record<string, string>): Response {
    return {
      status: 304,
      ok: false,
      headers: new Headers(headers),
      body: {
        cancel: () => Promise.resolve(),
        getReader: () => {
          throw new Error("a 304 response body must never be read");
        },
      },
    } as unknown as Response;
  }

  it("sends conditional headers echoing the stored validators on refresh", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("feodo", feodoEntries(), T0, {
      etag: "\"feodo-v1\"",
      lastModified: "Wed, 02 Sep 2026 11:00:00 GMT",
    });
    const fetchMock = stubFetch(async () => new Response(null, { status: 304 }));

    clock.now = T0 + 16 * 60_000; // Feodo TTL is 15 min
    const result = await matchFeodo("50.16.16.211", clock.now);
    expect(result.status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const headers = requestHeaders(fetchMock);
    expect(headers.get("if-none-match")).toBe("\"feodo-v1\"");
    expect(headers.get("if-modified-since")).toBe("Wed, 02 Sep 2026 11:00:00 GMT");
  });

  it("serves cached data on a 304, never reads a body, and refreshes fetchedAt", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("feodo", feodoEntries(), T0, { etag: "\"feodo-v1\"" });
    const fetchMock = stubFetch(async () => notModifiedResponse({ etag: "\"feodo-v2\"" }));

    clock.now = T0 + 16 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");

    // fetchedAt moved to the 304 time: inside the new TTL window no request fires.
    clock.now = T0 + 20 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The validator carried by the 304 replaced the stored one.
    clock.now = T0 + 32 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestHeaders(fetchMock, 1).get("if-none-match")).toBe("\"feodo-v2\"");
  });

  it("fires exactly one request per TTL window across sequential lookups", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("dropv4", [dropEntry("1.0.0.0/16")], T0, { etag: "\"drop-v1\"" });
    const fetchMock = stubFetch(async () => new Response(null, { status: 304 }));

    // First TTL window (DROP TTL is 60 min): one refresh, then cache hits.
    clock.now = T0 + 61 * 60_000;
    expect((await matchDrop("1.0.0.5", 4)).status).toBe("matched");
    clock.now = T0 + 70 * 60_000;
    expect((await matchDrop("1.0.0.5", 4)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second TTL window starts 60 min after the 304 refreshed fetchedAt.
    clock.now = T0 + 122 * 60_000;
    expect((await matchDrop("1.0.0.5", 4)).status).toBe("matched");
    clock.now = T0 + 130 * 60_000;
    expect((await matchDrop("1.0.0.5", 4)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("stores validators from a 200 and sends them on the next refresh", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("feodo", feodoEntries(), T0, { etag: "\"feodo-old\"" });
    const fetchMock = stubFetch(
      async () =>
        new Response(FEODO_BODY, {
          status: 200,
          headers: { etag: "\"feodo-new\"", "last-modified": "Wed, 02 Sep 2026 12:30:00 GMT" },
        }),
    );

    clock.now = T0 + 16 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(requestHeaders(fetchMock, 0).get("if-none-match")).toBe("\"feodo-old\"");

    clock.now = T0 + 32 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const second = requestHeaders(fetchMock, 1);
    expect(second.get("if-none-match")).toBe("\"feodo-new\"");
    expect(second.get("if-modified-since")).toBe("Wed, 02 Sep 2026 12:30:00 GMT");
  });

  it("sends an unconditional GET when no validators are stored", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("feodo", feodoEntries(), T0);
    const fetchMock = stubFetch(async () => new Response(FEODO_BODY, { status: 200 }));

    clock.now = T0 + 16 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const headers = requestHeaders(fetchMock);
    expect(headers.get("if-none-match")).toBeNull();
    expect(headers.get("if-modified-since")).toBeNull();
  });

  it("sends an unconditional GET past the 24 h cap even with stored validators", async () => {
    const clock = mockNow(T0);
    // fetchedAt was kept fresh by 304s while the data itself aged past 24 h.
    setFeedStateForTests("feodo", feodoEntries(), T0 + 24 * 60 * 60_000, {
      etag: "\"feodo-v1\"",
      lastModified: "Wed, 02 Sep 2026 11:00:00 GMT",
      lastFullDownloadAtMs: T0,
    });
    const fetchMock = stubFetch(
      async () => new Response(FEODO_BODY, { status: 200, headers: { etag: "\"feodo-v2\"" } }),
    );

    clock.now = T0 + 25 * 60 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const forced = requestHeaders(fetchMock);
    expect(forced.get("if-none-match")).toBeNull();
    expect(forced.get("if-modified-since")).toBeNull();

    // The full download reset the cap: the next window revalidates conditionally.
    clock.now = T0 + 25 * 60 * 60_000 + 16 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestHeaders(fetchMock, 1).get("if-none-match")).toBe("\"feodo-v2\"");
  });

  it("clearFeedStateForTests resets stored validators", async () => {
    const clock = mockNow(T0);
    setFeedStateForTests("feodo", feodoEntries(), T0, {
      etag: "\"feodo-stale\"",
      lastModified: "Wed, 02 Sep 2026 11:00:00 GMT",
    });
    clearFeedStateForTests();

    const fetchMock = stubFetch(
      async () => new Response(FEODO_BODY, { status: 200, headers: { etag: "\"feodo-fresh\"" } }),
    );

    clock.now = T0 + 16 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    const first = requestHeaders(fetchMock);
    expect(first.get("if-none-match")).toBeNull();
    expect(first.get("if-modified-since")).toBeNull();

    clock.now = T0 + 32 * 60_000;
    expect((await matchFeodo("50.16.16.211", clock.now)).status).toBe("matched");
    expect(requestHeaders(fetchMock, 1).get("if-none-match")).toBe("\"feodo-fresh\"");
  });
});
