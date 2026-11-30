import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";

const { currentLocale } = vi.hoisted(() => ({ currentLocale: { value: "en" } }));

vi.mock("@/lib/request-locale", () => ({
  getRequestLocale: async () => currentLocale.value,
}));

import type { Locale } from "@/lib/i18n";
import { canonicalUrl, siteConfig } from "@/lib/seo";
import { generateMetadata as asnMetadata } from "./asn/page";
import { generateMetadata as asnDeepLinkMetadata } from "./asn/[asn]/page";
import { generateMetadata as cdnMetadata } from "./cdn/page";
import { generateMetadata as checkMetadata } from "./check/page";
import { generateMetadata as dnsMetadata } from "./dns/page";
import { generateMetadata as homeMetadata } from "./page";
import { generateMetadata as pingMetadata } from "./ping/page";
import { generateMetadata as privacyMetadata } from "./privacy-policy/page";
import { generateMetadata as reputationMetadata } from "./reputation/page";
import { generateMetadata as termsMetadata } from "./terms-of-use/page";
import { generateMetadata as whoisMetadata } from "./whois/page";

/**
 * Every route a crawler can index, resolved through its real
 * `generateMetadata`. Written out on purpose: deriving the list from the
 * filesystem would skip a new page that forgot to export it.
 */
const ROUTES: Array<{ path: string; load: () => Promise<Metadata> }> = [
  { path: "/", load: homeMetadata },
  { path: "/check", load: checkMetadata },
  { path: "/asn", load: asnMetadata },
  { path: "/ping", load: pingMetadata },
  { path: "/dns", load: dnsMetadata },
  { path: "/whois", load: whoisMetadata },
  { path: "/cdn", load: cdnMetadata },
  { path: "/reputation", load: reputationMetadata },
  { path: "/privacy-policy", load: privacyMetadata },
  { path: "/terms-of-use", load: termsMetadata },
  {
    path: "/asn/AS13335",
    load: () =>
      asnDeepLinkMetadata({
        params: Promise.resolve({ asn: "AS13335" }),
        searchParams: Promise.resolve({}),
      }),
  },
];

/** A Latin, a Cyrillic-adjacent, an RTL and a CJK catalog. */
const LOCALES: Locale[] = ["en", "de", "ar", "ja"];

function absoluteTitle(metadata: Metadata): string {
  const title = metadata.title;
  if (!title || typeof title === "string" || !("absolute" in title)) {
    throw new Error("Every page must set an absolute document title");
  }
  return title.absolute as string;
}

async function resolveRoutes(locale: Locale) {
  currentLocale.value = locale;

  const entries = [];
  for (const route of ROUTES) {
    entries.push({ path: route.path, metadata: await route.load() });
  }
  return entries;
}

describe("route metadata", () => {
  for (const locale of LOCALES) {
    it(`gives every route a unique, canonical, indexable snippet (${locale})`, async () => {
      const entries = await resolveRoutes(locale);

      for (const { path, metadata } of entries) {
        const title = absoluteTitle(metadata);
        const description = String(metadata.description ?? "").trim();

        expect(title.length, `${path} title`).toBeGreaterThan(5);
        // The brand suffix is what keeps two tools apart in a SERP list.
        expect(
          title === siteConfig.name || title.endsWith(`| ${siteConfig.name}`),
          `${path} title "${title}"`,
        ).toBe(true);

        expect(description.length, `${path} description`).toBeGreaterThan(10);
        expect(metadata.alternates?.canonical, path).toBe(canonicalUrl(path));
        expect(metadata.openGraph?.url, path).toBe(canonicalUrl(path));
        expect(metadata.robots).toMatchObject({ index: true, follow: true });
        expect(
          (metadata.robots as { googleBot?: unknown }).googleBot,
          `${path} googleBot directives`,
        ).toBeDefined();
      }

      // Duplicate titles or descriptions make two pages compete for one
      // snippet, so each route has to say something of its own.
      const titles = entries.map((entry) => absoluteTitle(entry.metadata));
      const descriptions = entries.map((entry) =>
        String(entry.metadata.description),
      );

      expect(new Set(titles).size, titles.join(" | ")).toBe(titles.length);
      expect(new Set(descriptions).size).toBe(descriptions.length);
    });
  }
});

describe("route keywords", () => {
  it("never repeats a keyword after the site list is merged in", async () => {
    for (const locale of LOCALES) {
      for (const { path, metadata } of await resolveRoutes(locale)) {
        const keywords = (metadata.keywords as string[] | undefined) ?? [];
        const normalized = keywords.map((keyword) =>
          keyword.trim().toLowerCase(),
        );

        expect(keywords.length, `${path} keywords`).toBeGreaterThan(0);
        expect(new Set(normalized).size, `${path} repeats a keyword`).toBe(
          normalized.length,
        );
      }
    }
  });
});
