import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { markToasterMounted, markToasterUnmounted, notify, onToasterRequested } from "./notify";

describe("notify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    markToasterUnmounted();
  });

  it("requests the toaster and waits until it is mounted before toasting", async () => {
    const requested = vi.fn();
    const unsubscribe = onToasterRequested(requested);

    const pending = notify("success", "Copied");
    expect(requested).toHaveBeenCalledOnce();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(toast.success).not.toHaveBeenCalled();

    markToasterMounted();
    await pending;
    expect(toast.success).toHaveBeenCalledWith("Copied");
    unsubscribe();
  });

  it.each(["success", "error"] as const)(
    "emits only valid %s notifications when toaster readiness is delayed",
    async (kind) => {
      let valid = true;
      const stale = notify(kind, "Stale copy", () => valid);
      valid = false;
      const current = notify(kind, "Current copy", () => true);
      expect(toast[kind]).not.toHaveBeenCalled();

      markToasterMounted();
      await Promise.all([stale, current]);

      expect(toast[kind].mock.calls).toEqual([["Current copy"]]);
    },
  );
});
