import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { ToolPageShell } from "@/components/tool-page-shell";
import { getLocaleSchemaLanguage } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/request-locale";
import { canonicalUrl, createPageMetadata, siteConfig } from "@/lib/seo";
import {
  getPrivacyContactEmail,
  getPrivacyContent,
  getPrivacyControllerName,
} from "@/lib/privacy";
import { splitEmail, type EmailParts } from "@/lib/email";
import { ObfuscatedEmail } from "@/components/obfuscated-email";
import { StructuredData } from "@/components/structured-data";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const content = getPrivacyContent(locale);
  return createPageMetadata({
    title: content.title,
    description: content.subtitle,
    path: "/privacy-policy",
    keywords: [content.title, "GDPR", "DSGVO"],
    locale,
  });
}

interface ParagraphTokens {
  emailParts: EmailParts | null;
  emailFallback: string;
}

/**
 * Substitutes the plain-text {controller} token, then splits on {email} and
 * renders the contact address via a client component that assembles it in the
 * browser (keeping it out of the HTML), or a muted fallback when unset.
 */
function renderParagraph(
  text: string,
  controller: string,
  tokens: ParagraphTokens,
) {
  const resolved = text.replace("{controller}", controller);
  const parts = resolved.split("{email}");
  if (parts.length === 1) return resolved;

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

export default async function DatenschutzPage() {
  const locale = await getRequestLocale();
  const content = getPrivacyContent(locale);
  const emailParts = splitEmail(getPrivacyContactEmail() ?? "");
  const controller =
    getPrivacyControllerName() ?? content.controllerNotConfigured;
  const pageUrl = canonicalUrl("/privacy-policy");

  return (
    <ToolPageShell
      locale={locale}
      icon={ShieldCheck}
      title={content.title}
      subtitle={content.subtitle}
      structuredPath="/privacy-policy"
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
                    controller,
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
