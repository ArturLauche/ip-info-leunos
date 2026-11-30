import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ToolKey } from "@/components/shell/nav-config";
import type { Locale } from "@/lib/i18n";
import { getToolTranslation } from "@/lib/tool-i18n";
import { ToolStructuredData } from "./tool-structured-data";

const ROUTES: Record<ToolKey, string> = {
  home: "/",
  check: "/check",
  asn: "/asn",
  ping: "/ping",
  dns: "/dns",
  whois: "/whois",
  cdn: "/cdn",
  reputation: "/reputation",
};

function readStructuredData(tool: ToolKey, locale: Locale = "en") {
  const html = renderToStaticMarkup(
    createElement(ToolStructuredData, {
      tool,
      path: ROUTES[tool],
      locale,
      name: `${tool} name`,
      description: `${tool} description`,
    }),
  );
  const json = html.slice(html.indexOf(">") + 1, html.lastIndexOf("</script>"));
  return JSON.parse(json.replace(/\\u003c/g, "<")) as Record<string, unknown>;
}

function featureList(data: Record<string, unknown>): string[] {
  return (data.featureList as string[] | undefined) ?? [];
}

describe("ToolStructuredData", () => {
  it("never advertises UI column headers or empty-state copy as features", () => {
    const t = getToolTranslation("en");
    const noise = [
      t.dnsTableType,
      t.dnsTableValue,
      t.dnsNoRecords,
      t.noWhoisData,
    ];

    for (const tool of Object.keys(ROUTES) as ToolKey[]) {
      const features = featureList(readStructuredData(tool));
      for (const entry of noise) {
        expect(features, `${tool} leaked "${entry}"`).not.toContain(entry);
      }
    }
  });

  it("omits a feature list that would only repeat the description", () => {
    expect(readStructuredData("dns")).not.toHaveProperty("featureList");
  });

  it("keeps real capabilities and never duplicates the description", () => {
    const t = getToolTranslation("en");
    const asn = readStructuredData("asn");

    expect(featureList(asn)).toEqual(
      expect.arrayContaining([t.asnPrefixes, t.asnRouting, t.asnPeeringDb]),
    );

    for (const tool of Object.keys(ROUTES) as ToolKey[]) {
      const data = readStructuredData(tool);
      expect(featureList(data), tool).not.toContain(data.description);
      expect(new Set(featureList(data)).size, tool).toBe(
        featureList(data).length,
      );
    }
  });

  it("publishes the shared brand card as an image, not a screenshot", () => {
    const data = readStructuredData("dns");

    expect(data).not.toHaveProperty("screenshot");
    expect(data.image).toMatchObject({
      "@type": "ImageObject",
      width: 1200,
      height: 630,
    });
  });

  it("describes the same application node the page graph links to", () => {
    for (const tool of Object.keys(ROUTES) as ToolKey[]) {
      const data = readStructuredData(tool);
      const url = `https://ip-info.leunos.com${ROUTES[tool] === "/" ? "" : ROUTES[tool]}`;

      expect(data["@id"]).toBe(`${url}#web-application`);
      expect(data.mainEntityOfPage).toEqual({ "@id": `${url}#webpage` });
    }
  });
});
