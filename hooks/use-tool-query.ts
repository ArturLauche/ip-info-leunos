"use client";

import { useCallback, useEffect, useState } from "react";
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

  useEffect(() => {
    if (observe(key) !== "external") return;
    // A revision also resets a local draft when navigation returns to the same
    // value we last synchronized (e.g. clearing a self-submitted deep link).
    setQuerySync((previous) => ({ query: key, revision: previous.revision + 1 }));
  }, [key, observe]);

  return { querySync, markSubmitted };
}
