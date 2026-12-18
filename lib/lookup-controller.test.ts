import { describe, expect, it, vi } from "vitest";

import { isRetryableLookupError } from "@/lib/api/error-message";
import { fetchWithRetry } from "@/lib/network/retry";
import { createToolQueryTracker } from "@/lib/tool-query-tracker";
import {
  LookupController,
  planLookupEffect,
  retryQueryFor,
  type LookupState,
} from "./lookup-controller";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function createHarness<T>(
  execute: (query: string, signal: AbortSignal) => Promise<T>,
  extra: Partial<ConstructorParameters<typeof LookupController<T>>[0]> = {},
) {
  const states: LookupState<T>[] = [];
  const controller = new LookupController<T>({
    execute,
    onChange: (state) => states.push(state),
    ...extra,
  });
  return {
    controller,
    states,
    latest: () => states[states.length - 1],
  };
}

describe("LookupController", () => {
  it("keeps only the latest result when an earlier request resolves late", async () => {
    const requests = new Map<string, ReturnType<typeof deferred<string>>>();
    const signals = new Map<string, AbortSignal>();
    const { controller, latest } = createHarness(async (query, signal) => {
      signals.set(query, signal);
      const request = deferred<string>();
      requests.set(query, request);
      return request.promise;
    });

    const first = controller.run("a.example");
    const second = controller.run("b.example");

    expect(signals.get("a.example")?.aborted).toBe(true);
    expect(signals.get("b.example")?.aborted).toBe(false);
    expect(latest().loading).toBe(true);
    expect(latest().result).toBeNull();

    requests.get("b.example")!.resolve("B");
    await second;
    expect(latest()).toMatchObject({ loading: false, result: "B", error: null });

    // A transport that ignored cancellation resolves A anyway. The sequence
    // guard must drop it.
    requests.get("a.example")!.resolve("A");
    await first;
    expect(latest()).toMatchObject({ loading: false, result: "B", error: null });
  });

  it("drops a superseded rejection even when its signal never aborted", async () => {
    const requests = new Map<string, ReturnType<typeof deferred<string>>>();
    const { controller, states } = createHarness(async (query) => {
      const request = deferred<string>();
      requests.set(query, request);
      return request.promise;
    });

    const first = controller.run("a.example");
    const second = controller.run("b.example");

    requests.get("b.example")!.resolve("B");
    await second;
    const stateCount = states.length;

    requests.get("a.example")!.reject(new Error("late failure"));
    await first;
    expect(states).toHaveLength(stateCount);
  });

  it("cancel aborts the request and clears state without surfacing an error", async () => {
    const request = deferred<string>();
    let signal: AbortSignal | undefined;
    const { controller, latest } = createHarness<string>(async (_query, requestSignal) => {
      signal = requestSignal;
      return request.promise;
    });

    const pending = controller.run("example.com");
    controller.cancel();

    expect(signal?.aborted).toBe(true);
    expect(latest()).toEqual({ loading: false, error: null, result: null });

    request.resolve("late");
    await pending;
    expect(latest()).toEqual({ loading: false, error: null, result: null });
  });

  it("cancel during retry backoff stops the retry loop and leaves no error", async () => {
    const fetchImpl = vi.fn(async () => new Response("busy", { status: 503 }));
    const { controller, latest } = createHarness<string>((_query, signal) =>
      fetchWithRetry(
        "http://example.test/api",
        { signal },
        { signal, maxAttempts: 3, maxRetryAfterMs: 5_000, fetchImpl },
      ).then(() => "never"),
    );

    const pending = controller.run("example.com");
    await flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(latest().loading).toBe(true);

    controller.cancel();
    await pending;

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(latest()).toEqual({ loading: false, error: null, result: null });
  });

  it("invalidate stops late state updates after unmount", async () => {
    const request = deferred<string>();
    const { controller, states } = createHarness(async () => request.promise);

    const pending = controller.run("example.com");
    const count = states.length;
    controller.invalidate();

    request.resolve("late");
    await pending;
    expect(states).toHaveLength(count);
  });

  it("offers a retry only for retryable failures and re-runs the failed query", async () => {
    let attempts = 0;
    const { controller, latest } = createHarness<string>(async () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError("Failed to fetch");
      return "ok";
    });

    await controller.run("example.com");
    expect(latest().error).toMatchObject({ query: "example.com" });
    const retryQuery = retryQueryFor(latest(), isRetryableLookupError);
    expect(retryQuery).toBe("example.com");

    await controller.run(retryQuery!, { syncUrl: false });
    expect(latest()).toMatchObject({ loading: false, result: "ok", error: null });
    expect(attempts).toBe(2);
  });

  it("does not offer a retry for permanent failures, client errors, or after cancel", async () => {
    const permanent = createHarness<string>(async () => {
      throw new TypeError("permanent");
    });
    await permanent.controller.run("example.com");
    expect(retryQueryFor(permanent.latest(), () => false)).toBeNull();

    const cancelled = createHarness<string>(async () => "unused");
    await cancelled.controller.run("example.com");
    cancelled.controller.cancel();
    expect(retryQueryFor(cancelled.latest(), () => true)).toBeNull();

    const clientError = createHarness<string>(async () => "unused");
    clientError.controller.showError(new Error("invalid input"));
    expect(retryQueryFor(clientError.latest(), () => true)).toBeNull();
  });

  it("shows raw client-side errors without running a lookup", async () => {
    const execute = vi.fn(async () => "unused");
    const { controller, latest } = createHarness(execute);
    const error = new Error("invalid");

    controller.showError(error);

    expect(execute).not.toHaveBeenCalled();
    expect(latest().error).toEqual({ value: error });
    expect(latest().loading).toBe(false);
  });

  it("synchronizes the URL once per submission, in order", async () => {
    const events: string[] = [];
    const { controller } = createHarness<string>(
      async (query) => {
        events.push(`execute:${query}`);
        return query;
      },
      {
        buildHref: (query) => `/dns?target=${encodeURIComponent(query)}`,
        isCrossPath: () => false,
        markSubmitted: (query) => events.push(`submitted:${query}`),
        navigate: (href) => events.push(`navigate:${href}`),
      },
    );

    await controller.run("example.com");

    expect(events).toEqual([
      "submitted:example.com",
      "navigate:/dns?target=example.com",
      "execute:example.com",
    ]);
  });

  it("lets a destination page own a lookup when the href changes pathname", async () => {
    const execute = vi.fn(async () => "unused");
    const events: string[] = [];
    const { controller, states } = createHarness(execute, {
      buildHref: (query) => `/asn/${query}`,
      isCrossPath: () => true,
      markSubmitted: () => events.push("submitted"),
      navigate: (href) => events.push(`navigate:${href}`),
    });

    await controller.run("AS13335");

    expect(execute).not.toHaveBeenCalled();
    expect(events).toEqual(["navigate:/asn/AS13335"]);
    expect(states).toEqual([]);
  });

  it("does not re-run a locally submitted query when its URL echo is observed", async () => {
    const tracker = createToolQueryTracker("");
    const execute = vi.fn(async (query: string) => `result:${query}`);
    const { controller, latest } = createHarness(execute, {
      buildHref: (query) => `/dns?target=${encodeURIComponent(query)}`,
      markSubmitted: (query) => tracker.submitted(query),
      navigate: () => {},
    });

    await controller.run("example.com");
    expect(tracker.observed("example.com")).toBe("local");
    expect(execute).toHaveBeenCalledTimes(1);
    expect(latest().result).toBe("result:example.com");
  });

  it("runs identical repeated submissions", async () => {
    const execute = vi.fn(async (query: string) => query);
    const { controller } = createHarness(execute);

    await controller.run("example.com");
    await controller.run("example.com");

    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe("planLookupEffect", () => {
  const tokenA = { query: "a.example", revision: 0 };
  const tokenB = { query: "b.example", revision: 1 };
  const tokenEmpty = { query: "", revision: 2 };

  it("starts the deep-linked query on the first mount", () => {
    expect(
      planLookupEffect(null, {
        query: "a.example",
        syncToken: tokenA,
        refreshKey: "en",
        activeQuery: null,
      }),
    ).toEqual({ type: "start", query: "a.example" });
  });

  it("leaves an empty initial route alone", () => {
    expect(
      planLookupEffect(null, {
        query: "",
        syncToken: tokenEmpty,
        refreshKey: "en",
        activeQuery: null,
      }),
    ).toEqual({ type: "none" });
  });

  it("does nothing when neither the query nor the refresh key changed", () => {
    expect(
      planLookupEffect(
        { syncToken: tokenA, refreshKey: "en" },
        { query: "a.example", syncToken: tokenA, refreshKey: "en", activeQuery: "a.example" },
      ),
    ).toEqual({ type: "none" });
  });

  it("starts a new query only once when locale and query change in one commit", () => {
    // Previously the query-sync effect ran the new query and the refresh
    // effect immediately ran it again, issuing two API requests.
    expect(
      planLookupEffect(
        { syncToken: tokenA, refreshKey: "en" },
        { query: "b.example", syncToken: tokenB, refreshKey: "de", activeQuery: "a.example" },
      ),
    ).toEqual({ type: "start", query: "b.example" });
  });

  it("clears the view when the URL query is removed during a locale change", () => {
    expect(
      planLookupEffect(
        { syncToken: tokenA, refreshKey: "en" },
        { query: "", syncToken: tokenEmpty, refreshKey: "de", activeQuery: "a.example" },
      ),
    ).toEqual({ type: "clear" });
  });

  it("refreshes the on-screen query after a locale change, not the deep link", () => {
    expect(
      planLookupEffect(
        { syncToken: tokenA, refreshKey: "en" },
        { query: "a.example", syncToken: tokenA, refreshKey: "de", activeQuery: "b.example" },
      ),
    ).toEqual({ type: "refresh", query: "b.example" });
  });

  it("does not refresh when nothing is active on screen", () => {
    expect(
      planLookupEffect(
        { syncToken: tokenA, refreshKey: "en" },
        { query: "a.example", syncToken: tokenA, refreshKey: "de", activeQuery: null },
      ),
    ).toEqual({ type: "none" });
  });
});
