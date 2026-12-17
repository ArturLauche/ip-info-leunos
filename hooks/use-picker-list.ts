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

function activeOption(list: HTMLDivElement | null) {
  return list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
}

function reveal(option: HTMLElement | null | undefined) {
  option?.scrollIntoView({ block: "nearest", behavior: "instant" });
}

/** The portal can mount after its parent effect. Follow the actual listbox and
 * keep its announced option in view as the on-screen keyboard changes its size. */
export function usePickerList(active: string | number | undefined, query: string, fullHintWidth: number) {
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [compactHint, setCompactHint] = useState(false);

  useLayoutEffect(() => reveal(activeOption(list)), [list, active, query]);

  useEffect(() => {
    if (!list) return;
    const resize = new ResizeObserver(([entry]) => {
      // Focused inputs clip long placeholders mid-word. Use the shorter localized hint
      // when the space available in the panel (in em) is too small.
      setCompactHint(entry.contentRect.width < fullHintWidth * parseFloat(getComputedStyle(list).fontSize));
      reveal(activeOption(list));
    });
    resize.observe(list);
    return () => resize.disconnect();
  }, [list, fullHintWidth]);

  function canActivateOption() {
    const option = activeOption(list);
    if (!list || !option) return false;
    const clip = list.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (clip.height > 0 && row.height > 0 && row.bottom > clip.top && row.top < clip.bottom) {
      return true;
    }

    // Let people scroll freely. If Enter would act on a hidden option, reveal
    // it instead so they can decide whether to activate it.
    reveal(option);
    return false;
  }

  return { listRef: setList, compactHint, canActivateOption };
}
