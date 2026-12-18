"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { readApiResponse } from "@/lib/api/client";
import { isRetryableLookupError } from "@/lib/api/error-message";
import {
  LookupController,
  planLookupEffect,
  retryQueryFor,
  type LookupEffectMemory,
  type LookupState,
} from "@/lib/lookup-controller";
import { fetchWithRetry } from "@/lib/network/retry";
import { useToolQuery } from "@/hooks/use-tool-query";

interface ToolLookupOptions {
  /** Builds the API URL for a submitted query. */
  buildApiUrl: (query: string) => string;
  /** Builds the browser URL reflected via router.replace, or null to skip. */
  buildHref?: (query: string) => string | null;
  /**
   * Maps a thrown error to the user-facing message. Re-invoked on every
   * render, so displayed errors follow the active locale after a language
   * switch instead of freezing the translation from when they were thrown.
   */
  mapError: (error: unknown) => string;
  /** Runs the lookup automatically for this query on mount and when it changes. */
  initialQuery?: string;
  /**
   * Invalidates the current result when it changes. Only language-sensitive
   * tools pass a value (their locale): the API returns localized result fields
   * (e.g. ip-api country/region/city names), so a language switch has to re-run
   * the lookup instead of leaving rendered values in the previous language.
   * Locale-neutral tools omit it and never refetch on a language switch.
   */
  refreshKey?: string;
  /** Resets tool-specific state when a new lookup starts. */
  onStart?: () => void;
}

/**
 * Shared state machine for the single-input checker tools: loading/error/
 * result state, URL deep-link sync, auto-run for initial queries, and a
 * sequence guard so a slow earlier response can never overwrite the result
 * of a later lookup.
 *
 * Errors are stored raw (never as pre-rendered strings) and mapped through
 * `mapError` during render, so the message always reflects the current
 * `t`/locale of the owning checker. The async lifecycle lives in
 * `LookupController`; this hook binds it to React state and effects.
 */
export function useToolLookup<T>(options: ToolLookupOptions) {
  const router = useRouter();
  const { refreshKey } = options;
  // A deep link fetches as soon as it mounts, so the server HTML and first
  // client render already show the pending state instead of a flash of the
  // empty state.
  const initialLoading = Boolean(options.initialQuery?.trim());
  const [state, setState] = useState<LookupState<T>>(() => ({
    loading: initialLoading,
    error: null,
    result: null,
  }));
  const { querySync, markSubmitted, pendingSyncRef } = useToolQuery(options.initialQuery);

  // Latest render-scoped callbacks, read by the long-lived controller.
  const optionsRef = useRef(options);
  const routerRef = useRef(router);
  useEffect(() => {
    optionsRef.current = options;
    routerRef.current = router;
  });

  // Created lazily from effects and handlers (never during render). It reads
  // the latest api/URL callbacks through the refs above.
  const controllerRef = useRef<LookupController<T> | null>(null);
  const controller = useCallback(() => {
    if (controllerRef.current === null) {
      controllerRef.current = new LookupController<T>({
        execute: (query, signal) =>
          fetchWithRetry(
            optionsRef.current.buildApiUrl(query),
            { signal },
            {
              signal,
              // Loading stays visible during the backoff, so keep the budget
              // short: 1s and 2s between at most three attempts.
              maxAttempts: 3,
              maxRetryAfterMs: 5_000,
            },
          ).then((response) => readApiResponse<T>(response)),
        onChange: setState,
        onStart: () => optionsRef.current.onStart?.(),
        buildHref: (query) => optionsRef.current.buildHref?.(query) ?? null,
        isCrossPath: (href) =>
          new URL(href, window.location.href).pathname !== window.location.pathname,
        navigate: (href) => routerRef.current.replace(href, { scroll: false }),
        markSubmitted,
        initialLoading,
      });
    }
    return controllerRef.current;
  }, [markSubmitted, initialLoading]);

  // Derived, not state: re-mapping on every render keeps the message in the
  // language currently shown on screen (a stored string would go stale when
  // router.refresh() swaps the locale while an error is visible).
  const error = state.error ? options.mapError(state.error.value) : null;

  // Invalidate in-flight work on unmount (and on React Strict Mode's effect
  // replay): a late response must not update state or waste server egress.
  const memoryRef = useRef<LookupEffectMemory | null>(null);
  useEffect(() => {
    return () => {
      memoryRef.current = null;
      controllerRef.current?.invalidate();
    };
  }, []);

  // One effect for both triggers. Running them separately made a commit that
  // changed the deep link and the locale start the same lookup twice.
  useEffect(() => {
    // Defer while an external URL change classified earlier in this same
    // commit flush has not landed in querySync yet, so the pending navigation
    // wins over a locale refresh instead of re-fetching the outgoing query.
    // This relies on useToolQuery being called above: its sync effect is
    // registered earlier in this component, so it runs first in the flush and
    // sets pendingSyncRef before this effect reads it. The sync's own commit
    // then re-runs this effect with a new querySync object that no longer
    // matches the marker, which is cleared below before planning.
    if (pendingSyncRef.current === querySync) return;
    pendingSyncRef.current = null;

    const lookup = controller();
    const action = planLookupEffect(memoryRef.current, {
      query: querySync.query,
      syncToken: querySync,
      refreshKey,
      activeQuery: lookup.activeQuery,
    });
    memoryRef.current = { syncToken: querySync, refreshKey };

    switch (action.type) {
      case "start":
      case "refresh":
        void lookup.run(action.query, { syncUrl: false });
        break;
      case "clear":
        lookup.cancel();
        break;
      case "none":
        break;
    }
  }, [querySync, refreshKey, controller, pendingSyncRef]);

  const run = useCallback(
    (query: string, updateUrl = true) => controller().run(query, { syncUrl: updateUrl }),
    [controller],
  );
  const cancel = useCallback(() => controller().cancel(), [controller]);
  const showError = useCallback((value: unknown) => controller().showError(value), [controller]);

  const retryQuery = retryQueryFor(state, isRetryableLookupError);
  const retry = useCallback(() => {
    if (retryQuery) void controller().run(retryQuery, { syncUrl: false });
  }, [retryQuery, controller]);

  return {
    loading: state.loading,
    error,
    result: state.result,
    run,
    retry: retryQuery ? retry : undefined,
    showError,
    cancel,
    querySync,
  };
}
