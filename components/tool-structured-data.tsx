import type { ToolKey } from "@/components/shell/nav-config";
import { StructuredData } from "@/components/structured-data";
import {
  getTranslation,
  getLocaleSchemaLanguage,
  type Locale,
} from "@/lib/i18n";
import { getToolTranslation } from "@/lib/tool-i18n";
import { getUiCopy } from "@/lib/ui-copy";
import {
  canonicalUrl,
  defaultOpenGraphImage,
  siteConfig,
} from "@/lib/seo";

interface ToolStructuredDataProps {
  tool: ToolKey;
  /** Canonical path of the actual route, including deep links such as /asn/AS13335. */
  path: string;
  locale: Locale;
  name: string;
  description: string;
}

export function ToolStructuredData({
  tool,
  path,
  locale,
  name,
  description,
}: ToolStructuredDataProps) {
  const url = canonicalUrl(path);
  const t = getToolTranslation(locale);
  const baseT = getTranslation(locale);
  const ui = getUiCopy(locale);
  // `featureList` names capabilities the tool actually provides. Table column
  // headers ("Type", "Value") and empty-state sentences ("No records of the
  // selected type were returned.") described the UI, not the tool, so they are
  // not advertised to search engines as features.
  const capabilitiesByTool: Record<ToolKey, string[]> = {
    home: [baseT.detectedConnectionType, baseT.reverseDns],
    check: [baseT.asNumber, baseT.reverseDns],
    asn: [t.asnPrefixes, t.asnRouting, t.asnPeeringDb],
    ping: [
      t.pingModeHelperTcp,
      t.pingModeHelperUdp,
      t.pingModeHelperDatabase,
    ],
    dns: [],
    whois: [t.whoisRegistrar, t.whoisNameservers],
    cdn: [
      t.cdnMatchedSignals,
      t.cdnCnameChain,
      t.cdnInterestingHeaders,
    ],
    reputation: [
      t.reputationSectionThreats,
      t.reputationSectionSources,
      t.reputationScoreLabel,
    ],
  };
  // Blank entries and capabilities that only restate the description add no
  // information, so they are filtered out. When nothing survives, the property
  // is omitted rather than emitted as an empty or duplicated list.
  const features = capabilitiesByTool[tool].filter(
    (capability) => capability.trim() && capability !== description,
  );
  const language = getLocaleSchemaLanguage(locale);

  return (
    <StructuredData
      data={{
        "@context": "https://schema.org",
        "@type": ["WebApplication", "SoftwareApplication"],
        "@id": `${url}#web-application`,
        name,
        url,
        description,
        applicationCategory: "UtilitiesApplication",
        applicationSubCategory: ui.structuredDataCategory,
        operatingSystem: ui.structuredDataOperatingSystem,
        browserRequirements: ui.structuredDataBrowserRequirements,
        ...(features.length > 0 ? { featureList: features } : {}),
        isAccessibleForFree: true,
        inLanguage: language,
        offers: { "@type": "Offer", price: 0, priceCurrency: "EUR" },
        provider: { "@id": `${siteConfig.url}/#organization` },
        isPartOf: { "@id": `${siteConfig.url}/#website` },
        mainEntityOfPage: { "@id": `${url}#webpage` },
        // The shared brand card is an image of the app, not a screen capture,
        // so it is published as `image` rather than claimed as a `screenshot`.
        image: {
          "@type": "ImageObject",
          url: canonicalUrl(defaultOpenGraphImage),
          width: 1200,
          height: 630,
          caption: `${siteConfig.name} – ${name}`,
        },
      }}
    />
  );
}
