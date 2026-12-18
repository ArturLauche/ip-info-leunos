"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createToolQueryTracker } from "@/lib/tool-query-tracker";

/**
 * Tracks whether a URL change is an external navigation or the delayed echo
 * of a replace this component issued itself. Back/forward always counts as
 * external, even when the destination matches a pending submission.
 */
export function useToolUrlEcho(initialValue = "") {
  const key = initialValue.trim();
  const [tracker] = useState(() => createToolQueryTracker(key));

  useEffect(() => {
    // Back/forward is external even when its query matches a pending replace.
    const onPopState = () => tracker.clearPending();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [tracker]);

  const markSubmitted = useCallback((value: string) => tracker.submitted(value), [tracker]);
  const observe = useCallback((value: string) => tracker.observed(value), [tracker]);

  return { key, markSubmitted, observe };
}

/** Distinguishes external navigation from the URL echo of a local submission. */
export function useToolQuery(initialQuery = "") {
  const { key, markSubmitted, observe } = useToolUrlEcho(initialQuery);
  const [querySync, setQuerySync] = useState({ query: key, revision: 0 });
  // Set to the token an external navigation is about to replace, within the
  // same commit that classified it. querySync only catches up on the next
  // render, so consumers use this to defer work (notably a locale refresh)
  // until the pending navigation has landed instead of acting on a stale
  // token. Local echoes never set it: their key divergence is permanent.
  const pendingSyncRef = useRef<typeof querySync | null>(null);

  useEffect(() => {
    if (observe(key) !== "external") return;
    pendingSyncRef.current = querySync;
    // A revision also resets a local draft when navigation returns to the same
    // value we last synchronized (e.g. clearing a self-submitted deep link).
    setQuerySync((previous) => ({ query: key, revision: previous.revision + 1 }));
  }, [key, observe, querySync]);

  return { querySync, markSubmitted, pendingSyncRef };
}
