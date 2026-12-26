import { beforeEach, describe, expect, it, vi } from "vitest";

const dnsMock = vi.hoisted(() => ({
  lookup: vi.fn(),
  resolve: vi.fn(),
  reverse: vi.fn(),
}));

vi.mock("node:dns/promises", () => ({ default: dnsMock }));

// The real assertPublicTarget runs against the mocked resolver, so the call
// counts below cover the whole route: the validation lookup plus the record
// fan-out.
import { GET } from "./route";

let hostCounter = 0;
const uniqueHost = () => `coalesce-${++hostCounter}.example.com`;
const request = (host: string, client: string) =>
  new Request(`http://localhost/api/dns?target=${host}`, {
    headers: { "x-real-ip": client },
  });

const EXAMPLE_ADDRESS = { address: "93.184.216.34", family: 4 };

beforeEach(() => {
  dnsMock.lookup.mockReset();
  dnsMock.resolve.mockReset();
  dnsMock.reverse.mockReset();
});

describe("GET /api/dns coalescing", () => {
  it("fans out resolver queries once for concurrent lookups of one host", async () => {
    const host = uniqueHost();
    dnsMock.lookup.mockResolvedValue([EXAMPLE_ADDRESS]);
    dnsMock.resolve.mockImplementation(async (_name: string, type: string) => {
      // Yield a macrotask so every concurrent request joins the single
      // flight before the shared fan-out settles.
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      if (type === "A") return [EXAMPLE_ADDRESS.address];
      throw Object.assign(new Error("no data"), { code: "ENODATA" });
    });

    const pending = [1, 2, 3, 4].map((n) =>
      GET(request(host, `203.0.113.${n}`)),
    );
    const bodies = await Promise.all(
      (await Promise.all(pending)).map((r) => r.json()),
    );

    // The public-target guard resolves once per request, before the cache.
    expect(dnsMock.lookup).toHaveBeenCalledTimes(4);
    // The record fan-out is shared by all four requests through the flight.
    expect(dnsMock.resolve).toHaveBeenCalledTimes(9);
    expect(dnsMock.resolve.mock.calls.map(([, type]) => type).sort()).toEqual([
      "A",
      "AAAA",
      "CAA",
      "CNAME",
      "MX",
      "NS",
      "SOA",
      "SRV",
      "TXT",
    ]);
    for (const body of bodies) {
      expect(body.ok).toBe(true);
      expect(body.data).toEqual(bodies[0].data);
      expect(body.data.addresses).toEqual([EXAMPLE_ADDRESS]);
      expect(body.data.records).toEqual([
        { type: "A", value: EXAMPLE_ADDRESS.address },
      ]);
    }
  });

  it("answers 400 network_error when target resolution fails and retries on the next request", async () => {
    const host = uniqueHost();
    dnsMock.lookup.mockRejectedValueOnce(
      Object.assign(new Error("try again"), { code: "EAI_AGAIN" }),
    );
    dnsMock.lookup.mockResolvedValue([EXAMPLE_ADDRESS]);
    dnsMock.resolve.mockRejectedValue(
      Object.assign(new Error("no data"), { code: "ENODATA" }),
    );

    const failedResponse = await GET(request(host, "203.0.113.20"));
    const failed = await failedResponse.json();

    expect(failedResponse.status).toBe(400);
    expect(failed.ok).toBe(false);
    expect(failed.error.code).toBe("network_error");
    expect(dnsMock.lookup).toHaveBeenCalledTimes(1);
    expect(dnsMock.resolve).not.toHaveBeenCalled();

    const recovered = await (await GET(request(host, "203.0.113.21"))).json();

    expect(recovered.ok).toBe(true);
    expect(recovered.data.lookupError).toBeNull();
    expect(recovered.data.lookupErrorCode).toBeNull();
    expect(recovered.data.addresses).toEqual([EXAMPLE_ADDRESS]);
    expect(dnsMock.lookup).toHaveBeenCalledTimes(2);
    expect(dnsMock.resolve).toHaveBeenCalledTimes(9);
  });

  it("resolves a cache-miss hostname with one validated lookup and nine record queries", async () => {
    const host = uniqueHost();
    // Nineteen answers with a mid-list duplicate: the payload must show
    // exactly the deduped set the guard validated, capped at sixteen.
    const unique = Array.from(
      { length: 18 },
      (_, index) => `93.184.216.${index + 1}`,
    );
    dnsMock.lookup.mockResolvedValue([
      { address: unique[0], family: 4 },
      { address: unique[1], family: 4 },
      { address: unique[0], family: 4 },
      ...unique.slice(2).map((address) => ({ address, family: 4 })),
    ]);
    dnsMock.resolve.mockRejectedValue(
      Object.assign(new Error("no data"), { code: "ENODATA" }),
    );

    const miss = await (await GET(request(host, "203.0.113.30"))).json();

    expect(miss.ok).toBe(true);
    expect(dnsMock.lookup).toHaveBeenCalledTimes(1);
    expect(dnsMock.lookup).toHaveBeenCalledWith(host, {
      all: true,
      verbatim: true,
    });
    expect(dnsMock.resolve).toHaveBeenCalledTimes(9);
    expect(miss.data.addresses).toEqual(
      unique.slice(0, 16).map((address) => ({ address, family: 4 })),
    );

    const hit = await (await GET(request(host, "203.0.113.31"))).json();

    expect(hit.ok).toBe(true);
    expect(hit.data).toEqual(miss.data);
    // The guard still validates every request; the record fan-out is cached.
    expect(dnsMock.lookup).toHaveBeenCalledTimes(2);
    expect(dnsMock.resolve).toHaveBeenCalledTimes(9);
  });
});
