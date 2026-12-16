import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import {
  schemaInLanguage,
  siteConfig,
  getSiteDescription,
  getSiteKeywords,
} from "@/lib/seo";
import { getToolTranslation } from "@/lib/tool-i18n";
import { buildWebSiteSearchAction } from "@/lib/structured-data";
import { ThemeProvider } from "@/components/theme-provider";
import { DeferredToaster } from "@/components/deferred-toaster";
import { StructuredData } from "@/components/structured-data";
import { AppShell } from "@/components/shell/app-shell";
import { I18nProvider } from "@/components/i18n-provider";
import { getI18nDictionaries } from "@/lib/i18n-dictionaries";
import {
  getIntlLocale,
  getLocaleDirection,
  getLocaleOpenGraphLanguage,
} from "@/lib/i18n";
import { getRequestLocale } from "@/lib/request-locale";

const baseMetadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "IP Info - Your public IP and network details",
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  // Canonical URLs are set per page via createPageMetadata. A root canonical
  // would leak onto the 404 route and tell crawlers that missing URLs are the homepage.
  alternates: {
    types: {
      "text/plain": `${siteConfig.url}/llms.txt`,
    },
  },
  applicationName: siteConfig.name,
  referrer: "origin-when-cross-origin",
  keywords: siteConfig.keywords,
  creator: siteConfig.name,
  publisher: siteConfig.name,
  category: "technology",
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      {
        url: "/icon-light-32x32.png",
        sizes: "32x32",
        type: "image/png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        sizes: "32x32",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    ...baseMetadata,
    description: getSiteDescription(locale),
    keywords: getSiteKeywords(locale),
    openGraph: {
      ...baseMetadata.openGraph,
      locale: getLocaleOpenGraphLanguage(locale),
      description: getSiteDescription(locale),
    },
    twitter: {
      ...baseMetadata.twitter,
      description: getSiteDescription(locale),
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

function getJsonLd(locale: Parameters<typeof getSiteDescription>[0]) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteConfig.url}/#organization`,
        name: siteConfig.name,
        url: siteConfig.url,
        logo: {
          "@type": "ImageObject",
          // 512px is the largest raster mark the project ships. Engines render
          // the logo at small sizes but fetch a source big enough for knowledge
          // panel use; the 180px touch icon was below that comfort margin.
          url: `${siteConfig.url}/icon-512.png`,
          width: 512,
          height: 512,
          caption: `${siteConfig.name} – ${getToolTranslation(locale).brandTagline}`,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}/#website`,
        name: siteConfig.name,
        url: siteConfig.url,
        description: getSiteDescription(locale),
        inLanguage: schemaInLanguage,
        publisher: { "@id": `${siteConfig.url}/#organization` },
        potentialAction: buildWebSiteSearchAction(),
      },
      // The WebApplication node is emitted per page by ToolStructuredData;
      // a second site-wide copy here would duplicate the graph on every route.
    ],
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getRequestLocale();

  return (
    // lang follows the negotiated locale so the declared document language
    // always matches the UI language the shell and checkers render. The
    // registry tag is the full BCP 47 form (nb-NO, pt-BR, zh-TW, …).
    <html
      lang={getIntlLocale(locale)}
      dir={getLocaleDirection(locale)}
      // Lets Next.js pin scroll-behavior to auto while a route change scrolls,
      // so smooth scrolling never animates a new page in from the old offset.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}
      >
        <StructuredData data={getJsonLd(locale)} />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <I18nProvider
            locale={locale}
            dictionaries={getI18nDictionaries(locale)}
          >
            <AppShell>{children}</AppShell>
            <DeferredToaster position="top-center" />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
