"use client";

import { useEffect, useLayoutEffect, useState } from "react";

// Some keyboards shrink only the visual viewport. Follow that space without
// moving the panel under the user's fingers during pinch zoom.
export const pickerDialogProps = {
  ref(panel: HTMLDivElement | null) {
    const viewport = window.visualViewport;
    if (!panel || !viewport) return;
    const fit = () => {
      const covered = viewport.scale === 1 && viewport.height + 1 < window.innerHeight;
      panel.style.top = covered ? `${viewport.offsetTop + 8}px` : "";
      panel.style.maxHeight = covered ? `${Math.max(0, viewport.height - 16)}px` : "";
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  },
  onEscapeKeyDown(event: KeyboardEvent) {
    // Escape dismisses the IME candidate first, not the whole dialog.
    if (event.isComposing) event.preventDefault();
  },
};

function reveal(list: HTMLDivElement | null) {
  list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
}

/** The portal can mount after its parent effect. Follow the actual listbox and
 * keep its announced option in view as the on-screen keyboard changes its size. */
export function usePickerList(active: string | number | undefined, query: string, fullHintWidth: number) {
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [compactHint, setCompactHint] = useState(false);

  useLayoutEffect(() => reveal(list), [list, active, query]);

  useEffect(() => {
    if (!list) return;
    const resize = new ResizeObserver(([entry]) => {
      // Focused inputs clip long placeholders mid-word. Use the shorter localized hint
      // when the space available in the panel (in em) is too small.
      setCompactHint(entry.contentRect.width < fullHintWidth * parseFloat(getComputedStyle(list).fontSize));
      reveal(list);
    });
    resize.observe(list);
    return () => resize.disconnect();
  }, [list, fullHintWidth]);

  return { listRef: setList, compactHint };
}
