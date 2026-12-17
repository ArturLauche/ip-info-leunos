"use client";

import { useEffect, useState } from "react";

/** Persistent chrome must not keep the destination covered after Back or Forward. */
export function useShellOverlay(scope: "navigation" | "global") {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    // A navigation trigger disappears when the sidebar and phone bar trade places.
    const wide = scope === "navigation" ? window.matchMedia("(min-width: 64rem)") : null;
    window.addEventListener("popstate", close);
    wide?.addEventListener("change", close);
    return () => {
      window.removeEventListener("popstate", close);
      wide?.removeEventListener("change", close);
    };
  }, [open, scope]);

  return [open, setOpen] as const;
}
