import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // The trailing slash keeps the /asn tool page crawlable.
      disallow: ['/api/', '/asn/'],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  }
}
