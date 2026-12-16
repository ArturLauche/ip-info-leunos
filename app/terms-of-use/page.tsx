import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { ToolPageShell } from "@/components/tool-page-shell";
import { getLocaleSchemaLanguage } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/request-locale";
import { canonicalUrl, createPageMetadata, siteConfig } from "@/lib/seo";
import { getPrivacyContactEmail } from "@/lib/privacy";
import { getTermsContent } from "@/lib/terms";
import { splitEmail, type EmailParts } from "@/lib/email";
import { ObfuscatedEmail } from "@/components/obfuscated-email";
import { StructuredData } from "@/components/structured-data";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const content = getTermsContent(locale);
  return createPageMetadata({
    title: content.title,
    description: content.subtitle,
    path: "/terms-of-use",
    keywords: [content.title, "IP"],
    locale,
  });
}

interface ParagraphTokens {
  emailParts: EmailParts | null;
  emailFallback: string;
}

/**
 * Splits on {email} and renders the contact address via a client component that
 * assembles it in the browser (keeping it out of the HTML), or a muted fallback
 * when no contact address is configured.
 */
function renderParagraph(
  text: string,
  tokens: ParagraphTokens,
) {
  const parts = text.split("{email}");
  if (parts.length === 1) return text;

  const { emailParts, emailFallback } = tokens;

  return parts.map((part, index) => (
    <span key={index}>
      {part}
      {index < parts.length - 1 &&
        (emailParts ? (
          <ObfuscatedEmail
            user={emailParts.user}
            domain={emailParts.domain}
            className="font-medium text-foreground underline decoration-muted-foreground underline-offset-4 hover:decoration-current"
          />
        ) : (
          <span className="italic text-muted-foreground">
            {emailFallback}
          </span>
        ))}
    </span>
  ));
}

export default async function TermsOfUsePage() {
  const locale = await getRequestLocale();
  const content = getTermsContent(locale);
  const emailParts = splitEmail(getPrivacyContactEmail() ?? "");
  const pageUrl = canonicalUrl("/terms-of-use");

  return (
    <ToolPageShell
      locale={locale}
      icon={ScrollText}
      title={content.title}
      subtitle={content.subtitle}
      structuredPath="/terms-of-use"
    >
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          "@id": `${pageUrl}#article`,
          headline: content.title,
          description: content.subtitle,
          dateModified: content.lastUpdated,
          inLanguage: getLocaleSchemaLanguage(locale),
          mainEntityOfPage: { "@id": `${pageUrl}#webpage` },
          author: { "@id": `${siteConfig.url}/#organization` },
          publisher: { "@id": `${siteConfig.url}/#organization` },
          isPartOf: { "@id": `${siteConfig.url}/#website` },
        }}
      />
      <article className="w-full [overflow-wrap:anywhere]">
        <p className="border-b pb-4 text-xs text-muted-foreground tabular-nums">
          {content.lastUpdatedLabel}: {content.lastUpdated}
        </p>

        <div className="divide-y">
          {content.sections.map((section) => (
            <section key={section.heading} className="space-y-3 py-6">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {section.heading}
              </h2>
              {section.paragraphs?.map((paragraph, index) => (
                <p
                  key={index}
                  className="text-[0.9375rem] leading-7 text-foreground/85"
                >
                  {renderParagraph(
                    paragraph,
                    {
                      emailParts,
                      emailFallback: content.contactNotConfigured,
                    },
                  )}
                </p>
              ))}
              {section.bullets && (
                <ul className="space-y-2 ps-5">
                  {section.bullets.map((bullet, index) => (
                    <li
                      key={index}
                      className="list-disc text-[0.9375rem] leading-7 text-foreground/85 marker:text-muted-foreground/60"
                    >
                      {bullet}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
    </ToolPageShell>
  );
}
