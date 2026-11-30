import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { Waypoints } from "lucide-react";
import { AsnChecker } from "@/components/asn/asn-checker";
import { ToolPageShell } from "@/components/tool-page-shell";
import { normalizeAsnInput } from "@/lib/asn";
import { getRequestLocale } from "@/lib/request-locale";
import { createPageMetadata } from "@/lib/seo";
import type { SearchParamValue } from "@/lib/search-params";
import { getToolTranslation } from "@/lib/tool-i18n";

interface AsnDeepLinkPageProps {
  params: Promise<{
    asn: string;
  }>;
  searchParams: Promise<Record<string, SearchParamValue>>;
}

/**
 * Debug-only parameters the checker reads straight from the URL
 * (see `hasSourceInfoFlag`); they change what is rendered, so they survive the
 * canonical redirect.
 */
const SOURCE_INFO_PARAMS = ["source-info", "sourceInfo"] as const;

function readAsn(value: string) {
  try {
    return normalizeAsnInput(value);
  } catch {
    return null;
  }
}

/**
 * The redirect targets the canonical entity URL, so every other search
 * parameter is dropped on purpose: the deep link consumes none of them, and
 * carrying tracking or presentation parameters across would keep minting URLs
 * that differ only in the query string. The debug flag is the single exception
 * because it changes what the checker renders.
 */
function sourceInfoQuery(params: Record<string, SearchParamValue>): string {
  return SOURCE_INFO_PARAMS.some((key) => key in params)
    ? "?source-info=1"
    : "";
}

export async function generateMetadata({
  params,
}: AsnDeepLinkPageProps): Promise<Metadata> {
  const { asn } = await params;
  const locale = await getRequestLocale();
  const t = getToolTranslation(locale);
  const normalized = readAsn(asn);

  if (!normalized) {
    return createPageMetadata({
      title: t.asnTitle,
      description: t.asnSubtitle,
      path: "/asn",
      keywords: [t.asnTitle, "ASN", "PeeringDB", "BGP"],
      locale,
      // An unparseable ASN is a soft 404 that canonicalizes to /asn.
      index: false,
    });
  }

  return createPageMetadata({
    title: `${normalized.asn} – ${t.asnTitle}`,
    // The ASN leads so the snippet opens with the entity the query names;
    // trailing it after the sentence rendered as a dangling fragment.
    description: `${normalized.asn}: ${t.asnSubtitle}`,
    path: `/asn/${normalized.asn}`,
    keywords: [normalized.asn, t.asnTitle, "ASN", "PeeringDB", "BGP"],
    locale,
  });
}

export default async function AsnDeepLinkPage({
  params,
  searchParams,
}: AsnDeepLinkPageProps) {
  const locale = await getRequestLocale();
  const t = getToolTranslation(locale);
  const { asn } = await params;
  const normalized = readAsn(asn);

  // `AS8881`, `as8881`, `8881` and zero-padded forms all normalize to one
  // canonical path. A permanent redirect retires the variant instead of asking
  // crawlers to consolidate it through rel=canonical.
  if (normalized && normalized.asn !== asn) {
    permanentRedirect(
      `/asn/${normalized.asn}${sourceInfoQuery(await searchParams)}`,
    );
  }

  // The deep-linked ASN belongs in the visible H1: every /asn/[asn] page
  // shares the metadata template, so a static shell title would put thousands
  // of distinct pages behind one identical headline.
  const displayTitle = normalized
    ? `${normalized.asn} – ${t.asnTitle}`
    : t.asnTitle;

  return (
    <ToolPageShell
      locale={locale}
      active="asn"
      icon={Waypoints}
      title={displayTitle}
      subtitle={t.asnSubtitle}
      structuredPath={normalized ? `/asn/${normalized.asn}` : undefined}
      breadcrumbLabel={normalized?.asn}
      // Invalid input canonicalizes to /asn, so it must not describe itself as
      // a distinct ASN page in the structured-data graph.
      structuredData={Boolean(normalized)}
    >
      <AsnChecker initialAsn={asn} />
    </ToolPageShell>
  );
}
