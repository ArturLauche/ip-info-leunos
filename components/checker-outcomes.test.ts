import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CdnChecker } from "./cdn-checker";
import { withI18n } from "./i18n-test-utils";
import { ReputationChecker } from "./reputation-checker";
import { ApiClientError } from "@/lib/api/client";
import type { ReputationSummary } from "@/lib/reputation/model";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-tool-lookup", () => ({ useToolLookup: lookup }));

function renderResult(checker: ComponentType, result: unknown) {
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
    expect(html.match(/<h2[^>]*>([^<]*)<\/h2>/)?.[1]).toBe(label);
    expect(html).toContain("<bdi>fixture.example</bdi>");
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

describe("reputation verdict coverage", () => {
  const coverage = {
    checkedCount: 3,
    matchedCount: 0,
    policyCount: 0,
    cleanCount: 3,
    unavailableCount: 0,
    skippedCount: 1,
  };
  const result: ReputationSummary = {
    ip: "192.0.2.8",
    score: 0,
    rawScore: 0,
    level: "low",
    headline: "no_malicious_activity",
    coverage,
    evidence: [],
    contributions: [],
    threatCategories: [],
    mailCategories: [],
    contextCategories: [],
    networkContext: null,
    geo: null,
    network: null,
    sources: [
      { id: "spamhaus-zen", status: "clean" },
      { id: "spamcop", status: "clean" },
      { id: "dronebl", status: "clean" },
      { id: "greynoise", status: "not_configured" },
    ],
    checkedAt: "2026-12-04T10:00:00Z",
  };

  it.each([
    ["completed", {}, {}, "No malicious activity detected", "3 sources checked"],
    ["partial", {}, { unavailableCount: 2 }, "No malicious activity detected", "3 sources checked · 2 unavailable"],
    ["zero", {}, { checkedCount: 0, cleanCount: 0, unavailableCount: 3 }, "Unavailable", "0 sources checked · 3 unavailable"],
    ["confirmed threat", { score: 65, rawScore: 65, level: "high", headline: "high_risk" }, { matchedCount: 1, unavailableCount: 2 }, "High risk", "3 sources checked · 2 unavailable"],
  ] as const)("shows and announces the %s verdict with coverage", (_, summary, counts, verdict, statement) => {
    const html = renderResult(ReputationChecker, {
      ...result,
      ...summary,
      coverage: { ...coverage, ...counts },
    });
    expect(html.split('class="app-reputation-verdict-stats')[0]).toContain(`>${statement}</p>`);
    expectLiveText(html, `IP Reputation Check: 192.0.2.8. ${verdict}. ${statement}.`);
  });

  it.each([
    ["en", "No reputation checks completed."],
    ["de", "Es konnte keine Reputationsprüfung abgeschlossen werden."],
  ] as const)("reports incomplete reputation checks despite available metadata in %s", (locale, message) => {
    const error = new ApiClientError("upstream_error", "upstream failed", {
      sources: [
        { id: "ip-api", status: "available" },
        { id: "spamhaus-zen", status: "unavailable" },
        { id: "greynoise", status: "not_configured" },
      ],
    });
    lookup.mockImplementationOnce(({ mapError }) => ({
      error: mapError(error),
      retry: vi.fn(),
      querySync: { query: "", revision: 0 },
    }));
    const html = renderToStaticMarkup(withI18n(createElement(ReputationChecker), locale));
    expect(html.match(/role="alert".*?<span[^>]*>([^<]*)<\/span>/)?.[1]).toBe(message);
    expect(html).not.toContain("0 sources checked");
    expect(html).not.toContain("No malicious activity detected");
  });
});
