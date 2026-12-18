import { createElement, StrictMode, useEffect } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useToolLookup } from "@/hooks/use-tool-lookup";

const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Benign synthetic targets from the RFC 5737 documentation range; no real
// host is ever contacted because fetch is stubbed below.
const IP_A = "192.0.2.10";
const IP_B = "192.0.2.20";

interface HarnessProps {
  initialQuery: string;
  locale: string;
}

interface LookupResult {
  ip: string;
}

type Lookup = ReturnType<typeof useToolLookup<LookupResult>>;

let latest: Lookup | null = null;

function Harness({ initialQuery, locale }: HarnessProps) {
  const lookup = useToolLookup<LookupResult>({
    // The locale rides in the URL so every request is fully labeled
    // ("A/en", "B/de"); the real reputation route reads it from headers.
    buildApiUrl: (ip) => `/api/reputation?ip=${encodeURIComponent(ip)}&locale=${locale}`,
    buildHref: (ip) => `/reputation?ip=${encodeURIComponent(ip)}`,
    mapError: (error) => (error instanceof Error ? error.message : String(error)),
    refreshKey: locale,
    initialQuery,
  });
  // Published after each commit so tests can drive run/retry/cancel; mutating
  // module state during render is not allowed.
  useEffect(() => {
    latest = lookup;
  });
  return null;
}

const apiUrl = (ip: string, locale: string) =>
  `/api/reputation?ip=${encodeURIComponent(ip)}&locale=${locale}`;

const okResponse = (data: unknown) =>
  new Response(JSON.stringify({ ok: true, data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("useToolLookup URL/locale synchronization", () => {
  let fetchCalls: string[];
  let popstateListeners: Set<() => void>;
  let windowStub: {
    addEventListener: (type: string, listener: () => void) => void;
    removeEventListener: (type: string, listener: () => void) => void;
    location: { href: string; pathname: string };
  };
  let renderers: ReactTestRenderer[];
  let fetchBehavior: (url: string, init?: RequestInit) => Promise<Response>;

  beforeEach(() => {
    latest = null;
    fetchCalls = [];
    renderers = [];
    popstateListeners = new Set();
    fetchBehavior = async (url) =>
      okResponse({ ip: new URL(url, "http://localhost").searchParams.get("ip") });

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        fetchCalls.push(url);
        return fetchBehavior(url, init);
      }),
    );

    windowStub = {
      addEventListener: (type, listener) => {
        if (type === "popstate") popstateListeners.add(listener);
      },
      removeEventListener: (type, listener) => {
        if (type === "popstate") popstateListeners.delete(listener);
      },
      location: { href: `http://localhost/reputation?ip=${IP_A}`, pathname: "/reputation" },
    };
    vi.stubGlobal("window", windowStub);

    replaceMock.mockReset();
    replaceMock.mockImplementation((href: string) => {
      const url = new URL(href, "http://localhost");
      windowStub.location.href = url.href;
      windowStub.location.pathname = url.pathname;
    });
  });

  afterEach(async () => {
    for (const renderer of renderers) {
      await act(async () => {
        renderer.unmount();
      });
    }
    vi.unstubAllGlobals();
  });

  async function mount(props: HarnessProps): Promise<ReactTestRenderer> {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(createElement(Harness, props));
      await flush();
    });
    renderers.push(renderer);
    return renderer;
  }

  async function update(renderer: ReactTestRenderer, props: HarnessProps): Promise<void> {
    await act(async () => {
      renderer.update(createElement(Harness, props));
      await flush();
    });
  }

  async function interact(fn: () => unknown): Promise<void> {
    await act(async () => {
      await fn();
      await flush();
    });
  }

  it("fetches only the incoming query when the URL and locale change in one commit", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en")]);

    // One render delivers both the new deep link and the new locale, the way
    // a navigation to /de/reputation?ip=B re-renders the mounted checker.
    await update(renderer, { initialQuery: IP_B, locale: "de" });

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "de")]);
  });

  it("fetches nothing when the query is removed while the locale changes", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en")]);

    await update(renderer, { initialQuery: "", locale: "de" });

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en")]);
    expect(latest?.loading).toBe(false);
    expect(latest?.result).toBeNull();
    expect(latest?.error).toBeNull();
  });

  it("refreshes the current query exactly once on a locale-only change", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en")]);

    await update(renderer, { initialQuery: IP_A, locale: "de" });

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_A, "de")]);
  });

  it("fetches the new query once on a plain key-only external navigation", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en")]);

    // Only the query changes, so the combined effect does not run in the
    // classifying commit; the deferred sync must still land and start exactly
    // one lookup (guards against over-deferral).
    await update(renderer, { initialQuery: IP_B, locale: "en" });

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "en")]);
  });

  it("ignores a local submission's URL echo and refreshes the submitted query on a later locale change", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });

    await interact(() => latest?.run(IP_B));
    expect(replaceMock).toHaveBeenCalledWith(`/reputation?ip=${encodeURIComponent(IP_B)}`, {
      scroll: false,
    });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "en")]);

    // The router.replace echo arrives as a new initialQuery prop: no refetch.
    await update(renderer, { initialQuery: IP_B, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "en")]);

    // A later locale switch refreshes the submitted query, not the stale
    // deep link the URL sync still holds.
    await update(renderer, { initialQuery: IP_B, locale: "de" });
    expect(fetchCalls).toEqual([
      apiUrl(IP_A, "en"),
      apiUrl(IP_B, "en"),
      apiUrl(IP_B, "de"),
    ]);
  });

  it("refetches once when back/forward returns to an earlier query", async () => {
    const renderer = await mount({ initialQuery: IP_A, locale: "en" });
    await interact(() => latest?.run(IP_B));
    await update(renderer, { initialQuery: IP_B, locale: "en" });
    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "en")]);

    for (const listener of popstateListeners) listener();
    await update(renderer, { initialQuery: IP_A, locale: "en" });

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_B, "en"), apiUrl(IP_A, "en")]);
  });

  it("keeps the mount and race behavior under Strict Mode effect replay", async () => {
    // Strict Mode replays effects on mount. The initial key classifies as
    // "unchanged", so the deferral marker is never set on mount and the deep
    // link still starts; updates are not replayed, so the race fix must hold
    // there as well.
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        createElement(
          StrictMode,
          null,
          createElement(Harness, { initialQuery: IP_A, locale: "en" }),
        ),
      );
      await flush();
    });
    renderers.push(renderer);

    expect(fetchCalls.length).toBeGreaterThanOrEqual(1);
    expect(fetchCalls.every((url) => url === apiUrl(IP_A, "en"))).toBe(true);
    expect(latest?.result).toEqual({ ip: IP_A });

    const afterMount = fetchCalls.length;
    await act(async () => {
      renderer.update(
        createElement(
          StrictMode,
          null,
          createElement(Harness, { initialQuery: IP_B, locale: "de" }),
        ),
      );
      await flush();
    });

    expect(fetchCalls.slice(afterMount)).toEqual([apiUrl(IP_B, "de")]);
  });

  it("cancel aborts the in-flight request and clears the view", async () => {
    let requestSignal: AbortSignal | null | undefined;
    fetchBehavior = (_url, init) => {
      requestSignal = init?.signal;
      return new Promise<Response>(() => {});
    };
    await mount({ initialQuery: IP_A, locale: "en" });
    expect(latest?.loading).toBe(true);

    await interact(() => latest?.cancel());

    expect(requestSignal?.aborted).toBe(true);
    expect(latest?.loading).toBe(false);
    expect(latest?.result).toBeNull();
    expect(latest?.error).toBeNull();
  });

  it("retries the failed query in place without touching the URL", async () => {
    let attempt = 0;
    fetchBehavior = async (url) => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(
          JSON.stringify({ ok: false, error: { code: "upstream_error", message: "boom" } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return okResponse({ ip: new URL(url, "http://localhost").searchParams.get("ip") });
    };
    await mount({ initialQuery: IP_A, locale: "en" });
    expect(latest?.error).toBe("boom");
    expect(typeof latest?.retry).toBe("function");

    await interact(() => latest?.retry?.());

    expect(fetchCalls).toEqual([apiUrl(IP_A, "en"), apiUrl(IP_A, "en")]);
    expect(latest?.error).toBeNull();
    expect(latest?.result).toEqual({ ip: IP_A });
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
