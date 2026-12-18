import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => {
  throw new Error("chunk load failed");
});

import { markToasterMounted, markToasterUnmounted, notify } from "./notify";

describe("notify when the toast chunk cannot load", () => {
  it("settles quietly instead of rejecting on a failed dynamic import", async () => {
    markToasterUnmounted();
    markToasterMounted();

    await expect(notify("success", "Copied")).resolves.toBeUndefined();
  });
});
