import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { getTranslation } from "@/lib/i18n";
import { withI18n } from "./i18n-test-utils";
import { AddressText } from "./address-text";
import { describeIpLookup, IpDisplay } from "./ip-display";

const t = getTranslation("en");

describe("describeIpLookup", () => {
  it("names the lookup kind and the address it resolved to", () => {
    expect(describeIpLookup("203.0.113.7", null, false, t)).toBe(
      `${t.yourIpAddresses}: 203.0.113.7`,
    );
    expect(describeIpLookup(null, "2001:db8::1", true, t)).toBe(
      `${t.queriedIpAddress}: 2001:db8::1`,
    );
  });

  it("prefers IPv4 when both families resolved", () => {
    expect(describeIpLookup("198.51.100.4", "2001:db8::4", true, t)).toBe(
      `${t.queriedIpAddress}: 198.51.100.4`,
    );
  });

  it("falls back to the plain title when no address is known", () => {
    expect(describeIpLookup(null, null, false, t)).toBe(t.yourIpAddresses);
  });
});

describe("IpDisplay", () => {
  it("keeps a live region mounted next to the loading skeleton", () => {
    const html = renderToStaticMarkup(
      withI18n(createElement(IpDisplay, { targetIp: "198.51.100.4" })),
    );

    // The region must precede the content and stay empty until a result exists.
    const regionAt = html.indexOf('aria-live="polite"');
    expect(regionAt).toBeGreaterThan(-1);
    expect(html.indexOf('aria-live="polite"', regionAt + 1)).toBe(-1);
    expect(html.slice(regionAt, html.indexOf("</p>", regionAt))).toMatch(/>$/);
    expect(html.indexOf('aria-busy="true"')).toBeGreaterThan(regionAt);
  });
});

describe("AddressText", () => {
  it.each([
    ["198.51.100.238", "198.|51.|100.|238"],
    ["2001:db8::9", "2001:|db8::|9"],
    ["::ffff:192.0.2.1", "::|ffff:|192.|0.|2.|1"],
    ["2001:db8::", "2001:|db8::"],
    ["::1", "::|1"],
  ])("breaks %s only between complete groups", (value, breaks) => {
    const html = renderToStaticMarkup(createElement(AddressText, { value }));
    expect(html.replaceAll("<wbr/>", "|")).toBe(breaks);
    expect(html.replaceAll("<wbr/>", "")).toBe(value);
  });
});

describe("IpDisplay server-known addresses", () => {
  it("renders the visitor's header-derived addresses in the first HTML", () => {
    const html = renderToStaticMarkup(
      withI18n(
        createElement(IpDisplay, {
          initialAddresses: { ipv4: "203.0.113.9", ipv6: "2001:db8::9" },
        }),
      ),
    );

    const text = html.replaceAll("<wbr/>", "");
    expect(text).toContain("203.0.113.9");
    expect(text).toContain("2001:db8::9");
    const addressGroups = Array.from(text.matchAll(/<div class="app-ip-value-row [^"]*"><span[^>]*>([^<]+)<\/span><button[^>]*aria-label="([^"]+)"/g));
    expect(addressGroups.map(([, address, label]) => [address, label])).toEqual([
      ["203.0.113.9", `${t.copyIpLabel}: IPv4`],
      ["2001:db8::9", `${t.copyIpLabel}: IPv6`],
    ]);
    expect(html).toContain('aria-busy="true"');
  });

  it("never shows them for an explicit target lookup", () => {
    const html = renderToStaticMarkup(
      withI18n(
        createElement(IpDisplay, {
          targetIp: "198.51.100.4",
          initialAddresses: { ipv4: "203.0.113.9", ipv6: null },
        }),
      ),
    );

    expect(html.replaceAll("<wbr/>", "")).not.toContain("203.0.113.9");
  });
});
