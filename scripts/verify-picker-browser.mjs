/**
 * Run against a local production build. Install Playwright outside the project:
 *   npm install --prefix /tmp/ip-info-playwright playwright@1.62.1
 *   /tmp/ip-info-playwright/node_modules/.bin/playwright install chromium
 *   NODE_PATH=/tmp/ip-info-playwright/node_modules node scripts/verify-picker-browser.mjs
 * Pass a loopback URL to override http://127.0.0.1:3000 and set CHROMIUM_PATH
 * to use an existing Chromium. No browser requests leave the local app.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000");
assert.equal(url.protocol, "http:");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
const origin = url.origin;

function pickerState() {
  const input = document.activeElement;
  const id = input?.getAttribute("aria-activedescendant");
  const option = document.getElementById(id);
  const list = document.getElementById(input?.getAttribute("aria-controls"));
  if (!option || !list) return null;
  const row = option.getBoundingClientRect();
  const clip = list.getBoundingClientRect();
  return { id, visible: row.bottom > clip.top && row.top < clip.bottom };
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  async function check(name, run, options = {}) {
    const context = await browser.newContext({
      locale: "en-US",
      viewport: { width: 1180, height: 480 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
      ...options,
    });
    try {
      const blocked = [];
      await context.route("**/*", (route) => {
        const requested = new URL(route.request().url());
        if (requested.origin !== origin || requested.pathname.startsWith("/api/")) {
          blocked.push(requested.pathname);
          return route.abort("blockedbyclient");
        }
        return route.continue();
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(5000);
      await page.goto(origin + "/dns", { waitUntil: "networkidle" });
      await run(page, context);
      assert.deepEqual(blocked, [], "These fixtures only need local pages and assets");
      assert.deepEqual(errors, [], "No uncaught browser errors");
      console.log("PASS", name);
    } finally {
      await context.close();
    }
  }

  try {
    for (const [name, id] of [
      ["command", "command-item-1"],
      ["language", "language-option-es"],
    ]) {
      await check(name + ": Enter first reveals the hidden option; hold is not a confirmation",
        async (page, context) => {
          if (name === "command") {
            await page.keyboard.press("Control+k");
          } else {
            await page.locator("aside button[aria-haspopup=dialog]").click();
          }
          const list = page.locator("#" + name + "-list");
          await list.waitFor();
          const clip = await list.boundingBox();
          await page.mouse.move(clip.x + 3, clip.y + clip.height / 2);
          await page.keyboard.press("ArrowDown");
          assert.deepEqual(await page.evaluate(pickerState), { id, visible: true });

          await page.mouse.wheel(0, 2000);
          await page.waitForFunction(([selector, activeId]) => {
            const clip = document.querySelector(selector)?.getBoundingClientRect();
            const row = document.getElementById(activeId)?.getBoundingClientRect();
            return !!clip && !!row && row.bottom <= clip.top;
          }, ["#" + name + "-list", id]);
          assert.deepEqual(await page.evaluate(pickerState), { id, visible: false });

          await page.keyboard.down("Enter");
          assert.deepEqual(await page.evaluate(pickerState), { id, visible: true });
          assert.equal(new URL(page.url()).pathname, "/dns");
          assert.ok(!(await context.cookies()).some((cookie) => cookie.name === "ip-info-locale"));
          await page.keyboard.down("Enter");
          assert.deepEqual(await page.evaluate(pickerState), { id, visible: true });
          await page.keyboard.up("Enter");

          await page.keyboard.press("Enter");
          if (name === "command") {
            await page.waitForURL(origin + "/check");
            await page.getByRole("heading", { name: "IP Lookup", exact: true }).waitFor();
          } else {
            await page.waitForFunction(() => document.documentElement.lang === "es-ES");
            assert.equal((await context.cookies()).find((cookie) => cookie.name === "ip-info-locale")?.value, "es");
          }
          await list.waitFor({ state: "hidden" });
        });
    }

    await check("a visible command still opens with one Enter", async (page) => {
      await page.keyboard.press("Control+k");
      await page.locator("input[name=command]").fill("whois");
      assert.ok((await page.evaluate(pickerState))?.visible);
      await page.keyboard.press("Enter");
      await page.waitForURL(origin + "/whois");
    });

    await check("a visible language still switches with one Enter or a click", async (page) => {
      const trigger = page.locator("aside button[aria-haspopup=dialog]");
      await trigger.click();
      await page.locator("input[name=language]").fill("german");
      assert.ok((await page.evaluate(pickerState))?.visible);
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.documentElement.lang === "de-DE");
      await trigger.click();
      await page.locator("#language-option-en").click();
      await page.waitForFunction(() => document.documentElement.lang === "en");
    });

    for (const [width, height, locale, fontSize] of [
      [320, 640, "en-US", "200%"],
      [321, 740, "en-US", "200%"],
      [360, 800, "en-US", "200%"],
      [390, 844, "en-US", "200%"],
      [321, 740, "ar", "200%"],
      [360, 800, "ar", "200%"],
      [390, 844, "en-US", "100%"],
    ]) {
      await check(width + "x" + height + " " + locale + " " + fontSize + ": all touch targets fit",
        async (page) => {
          const layout = await page.evaluate((size) => {
            document.documentElement.style.fontSize = size;
            const nav = document.querySelector(".app-mobile-nav");
            const bounds = nav.getBoundingClientRect();
            const targets = [...nav.querySelectorAll(":scope > a, :scope > div > button")].map((target) => {
              const { left, right, top, bottom, width, height } = target.getBoundingClientRect();
              const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
              const fits = left >= Math.max(0, bounds.left) && right <= Math.min(innerWidth, bounds.right)
                && top >= bounds.top && bottom <= bounds.bottom;
              return { left, right, width, height, fits, hit: target.contains(hit) };
            });
            return { targets, coarse: matchMedia("(pointer: coarse)").matches,
              viewport: [innerWidth, innerHeight], rtl: document.documentElement.dir === "rtl" };
          }, fontSize);
          assert.deepEqual(layout.viewport, [width, height]);
          assert.equal(layout.coarse, true);
          assert.equal(layout.rtl, locale === "ar");
          assert.equal(layout.targets.length, 4);
          const targets = layout.targets.toSorted((a, b) => a.left - b.left);
          assert.ok(targets.every((t, i) => t.fits && t.hit && t.width >= 44 && t.height >= 44
            && (!i || targets[i - 1].right <= t.left)), JSON.stringify(layout));
          await page.locator(".app-mobile-nav > div > button[aria-haspopup=dialog]").tap();
          await page.locator(".app-nav-sheet").waitFor();
        }, { viewport: { width, height }, hasTouch: true, isMobile: true, locale });
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
