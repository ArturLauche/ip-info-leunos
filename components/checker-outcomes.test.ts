import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CdnChecker } from "./cdn-checker";
import { withI18n } from "./i18n-test-utils";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-tool-lookup", () => ({ useToolLookup: lookup }));

function renderResult(checker: typeof CdnChecker, result: unknown) {
  lookup.mockReturnValue({
    result,
    querySync: { query: "", revision: 0 },
  });
  return renderToStaticMarkup(withI18n(createElement(checker)));
}

function expectLiveText(html: string, text: string) {
  expect(html.match(/<p [^>]*aria-live="polite"[^>]*>([^<]*)<\/p>/)?.[1]).toBe(text);
}

describe("CDN result outcomes", () => {
  const result = {
    target: "fixture.example",
    reachable: true,
    usesCdn: false,
    reasonCode: "no_known_signature",
    resolvedIps: ["192.0.2.8"],
    matchedSignals: [],
    cnameChain: [],
    headers: [],
  };
  const ipLookup = 'href="/check?ip=192.0.2.8"';

  it.each([
    ["named provider", { usesCdn: true, detectedCdn: "Cloudflare", reasonCode: "matched_signals" }, "CDN detected: Cloudflare", false],
    ["generic proxy", { usesCdn: true, detectedCdn: "Unknown CDN / Reverse Proxy", reasonCode: "generic_proxy_headers" }, "Unknown CDN / reverse proxy", false],
    ["reachable no-match", {}, "No confident CDN match", true],
    ["unreachable", { reachable: false, reasonCode: "unreachable" }, "Target unreachable", true],
  ] as const)("shows and announces %s", (_, fixture, label, showIpLookup) => {
    const html = renderResult(CdnChecker, { ...result, ...fixture });
    expect(html).toContain(`>${label}</p>`);
    expectLiveText(html, `Target: fixture.example. ${label}`);
    expect(html.includes(ipLookup)).toBe(showIpLookup);
  });

  it("shows the resolved addresses independently of an unreachable HTTP probe", () => {
    const html = renderResult(CdnChecker, { ...result, reachable: false, reasonCode: "unreachable" });
    expect(html).toContain("Resolved addresses");
    expect(html).not.toContain("No provider matched");
    expect(html).not.toContain("No explicit CDN signal matched");
  });
});
