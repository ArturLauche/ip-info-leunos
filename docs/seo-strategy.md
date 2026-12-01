# SEO Strategy

This document records the search strategy for the site and the rules for
extending it. The guiding constraint is that SEO work must not add visible
clutter: no FAQ walls, no keyword-stuffed filler sections, and no changes to the
tool workflow.

## Principles

- **One canonical URL per route.** Query parameters are presentation state, not
  separate pages. Every page keeps its own `<link rel="canonical">`, and
  mechanically different spellings of the same page redirect to the canonical
  one instead of relying on the canonical tag alone.
- **Metadata carries the search intent; the UI stays clean.** Titles,
  descriptions, Open Graph tags, and JSON-LD do the work without adding
  on-page copy.
- **Structured data describes the real graph.** Pages are linked to the site,
  the organization, the tool application, and their breadcrumb trail. Deep
  links such as `/asn/AS13335` describe themselves, not their parent route.
  Nothing is published that the product does not actually do.
- **Crawl hygiene over volume.** Thin or invalid deep links are excluded from
  the index instead of being padded with filler text.
- **No fabricated trust signals.** No invented ratings, reviews, or
  certifications in structured data.
- **Every invariant is a test.** Snippet and schema rules are asserted in
  `app/metadata.test.ts` and `components/tool-structured-data.test.ts`, so a
  later copy change cannot silently duplicate two titles or re-advertise a
  table header as a feature.

## Audit (2026-11-30)

Checked against the production deployment, not just the source tree.

| Surface | State |
| --- | --- |
| Canonical URLs | One per route. `/dns/` answers `308` to `/dns`. Deep-link query state (`/check?ip=`, `/dns?target=`) canonicalizes to the clean path. |
| Document titles | `title.absolute` per route, brand-suffixed, localized from the catalogs. Home targets the "my IP" intent while the H1 stays the brand. |
| Descriptions | Localized per route. `/check` and `/whois` use the richer empty-state copy; the visible subtitles are short by design. |
| Structured data | `Organization`, `WebSite` + `SearchAction`, per-route `WebPage`, `BreadcrumbList`, `WebApplication`/`SoftwareApplication`, `Article` on legal pages. `@id` values are stable absolute URLs. |
| Sitemap | Ten indexable routes with `lastModified` derived from each route's own git history. Omitted (not build-stamped) when `.git` is unavailable, e.g. a Docker build. |
| Robots | `Allow: /`, `Disallow: /api/`, sitemap pointer. `/_next/` deliberately stays crawlable so JS and CSS render. |
| Soft 404s | Unknown paths return a real `404` with `noindex, nofollow`. Unparseable `/asn/*` keeps a `200` validation surface but sends `noindex, follow` and canonicalizes to `/asn`. |
| JSON API | `x-robots-tag: noindex` plus the `/api/` disallow rule. |
| Social cards | One 1200×630 brand image, referenced absolutely, with `og:image:alt` in the negotiated language. |
| `llms.txt` | Published as a `text/plain` alternate on every route and summarized in the site's machine-readable discovery surface. |

## Implemented

### Search-intent metadata

- The home document title targets the primary "my IP" intent (`My IP | IP Info`)
  while the visible H1 remains the localized brand.
- `/check` and `/whois` use the localized empty-state copy as their meta
  description; the shorter visible subtitles are unchanged.
- Every route keeps localized titles, descriptions, Open Graph/Twitter cards,
  keywords, `hreflang`-free canonical URLs (one URL per locale), and the
  `llms.txt` alternate link.
- Deep-link snippets lead with the entity they describe. `/asn/AS13335` used to
  render `… routing relationships and PeeringDB data. AS13335`, which reads as a
  truncated sentence in a SERP; it now renders `AS13335: …`.
- Keywords are merged case-insensitively, so a page that names its own tool no
  longer emits the site keyword list plus a duplicate of it.

### Structured data graph

- `WebPage` nodes describe each route with `url`, `name`, `description`,
  `inLanguage`, `isPartOf`, `primaryImageOfPage`, and `about`/`mainEntity`
  references to the matching `WebApplication`.
- `BreadcrumbList` nodes are emitted for every non-home page:
  - tool page: Home → Tool
  - deep link: Home → Tool → `AS13335`
  - legal page: Home → Page
- `WebApplication`/`SoftwareApplication` nodes use the actual route URL,
  including `/asn/AS13335`, and link back to the `WebPage` with
  `mainEntityOfPage`.
- `featureList` lists capabilities the tool actually provides. Table column
  headers ("Type", "Value") and empty-state sentences ("No records of the
  selected type were returned.") used to leak in from the translation catalog;
  they described the UI, not the product. When a tool has no capability beyond
  its own description, the property is omitted instead of restated.
- The shared brand card is published as `image`. It is not a screen capture, so
  claiming it as `screenshot` was a false signal.
- `Organization.logo` points at the 512×512 raster mark rather than the 180×180
  touch icon, which is below the size engines want for knowledge-panel use.

### Canonical URLs at the source

- `/asn/AS8881`, `/asn/as8881`, `/asn/8881` and zero-padded forms all normalize
  to one path. The non-canonical spellings now answer `308` to `/asn/AS8881`
  with the debug `source-info` flag preserved, so one URL reaches the index
  instead of several variants that have to be consolidated through
  `rel=canonical`.

### Crawl hygiene

- Invalid `/asn/[asn]` inputs render the normal validation surface but send
  `noindex, follow` and canonicalize to `/asn`; their structured data is
  suppressed because they are not distinct ASN pages.
- JSON API responses send `x-robots-tag: noindex` in addition to the `/api/`
  disallow rule and `cache-control: no-store`.
- `robots.txt`, `sitemap.xml`, canonical URLs, and `llms.txt` remain the single
  discovery surface. Sitemap `lastmod` stays tied to real commits, so unchanged
  pages do not look new on every deploy.

## Deliberately not implemented

- **FAQ blocks or filler paragraphs.** They add UI weight and rarely earn
  rich results; the tool itself is the content. Adding prose would also violate
  the "no UI changes" constraint this strategy is written against.
- **Enumerating `/asn/[asn]` deep links in the sitemap.** The set is unbounded,
  and each page renders its data client-side, so bulk submission would ask
  engines to crawl thousands of near-empty URLs. The curated examples that the
  ASN empty state links to already give crawlers a path in.
- **Locale-prefixed routes and `hreflang`.** The app intentionally negotiates
  one locale per URL. Adding `/de/...` routes would be an architecture and UI
  change, not an SEO-safe patch.
- **Fabricated ratings or review markup.** The site has no verified rating
  source.
- **Per-route generated Open Graph images.** The existing 1200×630 brand card
  is valid and lightweight; per-route images add build/runtime weight without
  affecting search ranking.
- **Keyword-stuffed meta keywords.** They are kept for compatibility with the
  existing metadata but are not used as a ranking lever.
- **Caching the HTML at the edge.** Pages are personalized by the visitor's
  address and the negotiated locale under `private, no-store`. Sharing them
  would require `Vary: Accept-Language` and per-visitor keys, which is a
  caching-behaviour change with a real correctness risk, not an SEO win.
- **Server-rendering provider data into `/asn/[asn]`.** It is the largest
  long-tail opportunity, but it turns every crawl hit into an upstream fan-out
  and needs its own rate-limit and caching budget.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` covers the snippet and schema invariants. For a deployment, confirm
in the rendered HTML: unique `<title>` and `<meta name="description">` per
route, a self-referencing `canonical`, `robots` matching intent, one
`application/ld+json` graph per node type, and that `/asn/as13335` answers a
`308` to `/asn/AS13335`. The browser check described in the README covers
client-side navigation over the same routes.
