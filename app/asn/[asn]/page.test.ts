import { describe, expect, it, vi } from "vitest";

const { redirects } = vi.hoisted(() => ({ redirects: [] as string[] }));

vi.mock("@/lib/request-locale", () => ({
  getRequestLocale: async () => "en",
}));
vi.mock("next/navigation", () => ({
  permanentRedirect: (url: string) => {
    redirects.push(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import { canonicalUrl, documentTitle, siteConfig } from "@/lib/seo";
import { getToolTranslation } from "@/lib/tool-i18n";
import AsnDeepLinkPage, { generateMetadata } from "./page";

const t = getToolTranslation("en");

const params = (asn: string) => Promise.resolve({ asn });
const searchParams = (query: Record<string, string> = {}) =>
  Promise.resolve(query);

async function redirectFor(asn: string, query: Record<string, string> = {}) {
  redirects.length = 0;

  await expect(
    AsnDeepLinkPage({ params: params(asn), searchParams: searchParams(query) }),
  ).rejects.toThrow(/NEXT_REDIRECT/);

  return [...redirects];
}

describe("/asn/[asn] canonical URL", () => {
  it("permanently redirects every non-canonical spelling", async () => {
    for (const variant of ["as13335", "13335", "013335", "As13335"]) {
      await expect(redirectFor(variant)).resolves.toEqual(["/asn/AS13335"]);
    }
  });

  it("keeps the debug source flag across the redirect", async () => {
    await expect(
      redirectFor("as13335", { "source-info": "1" }),
    ).resolves.toEqual(["/asn/AS13335?source-info=1"]);
    await expect(
      redirectFor("13335", { sourceInfo: "1" }),
    ).resolves.toEqual(["/asn/AS13335?source-info=1"]);
  });

  it("drops parameters the canonical deep link does not read", async () => {
    await expect(
      redirectFor("as13335", { utm_source: "newsletter", tab: "routing" }),
    ).resolves.toEqual(["/asn/AS13335"]);
  });

  it("serves the canonical form and invalid input without redirecting", async () => {
    for (const asn of ["AS13335", "not-an-asn", "4294967296"]) {
      redirects.length = 0;
      await expect(
        AsnDeepLinkPage({ params: params(asn), searchParams: searchParams() }),
      ).resolves.toBeDefined();
      expect(redirects, asn).toEqual([]);
    }
  });
});

describe("/asn/[asn] metadata", () => {
  it("opens the snippet with the ASN instead of trailing it", async () => {
    const metadata = await generateMetadata({
      params: params("AS13335"),
      searchParams: searchParams(),
    });

    expect(metadata.title).toEqual({
      absolute: documentTitle(`AS13335 – ${t.asnTitle}`),
    });
    expect(metadata.description).toBe(`AS13335: ${t.asnSubtitle}`);
    expect((metadata.description as string).endsWith("AS13335")).toBe(false);
    expect(metadata.alternates?.canonical).toBe(
      `${siteConfig.url}/asn/AS13335`,
    );
  });

  it("canonicalizes unparseable input to the tool page and marks it noindex", async () => {
    const metadata = await generateMetadata({
      params: params("not-an-asn"),
      searchParams: searchParams(),
    });

    expect(metadata.alternates?.canonical).toBe(canonicalUrl("/asn"));
    expect(metadata.robots).toMatchObject({ index: false, follow: true });
    expect(metadata.description).toBe(t.asnSubtitle);
  });
});
