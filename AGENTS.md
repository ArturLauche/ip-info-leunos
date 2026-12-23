# AGENTS.md — ip-info-leunos

Public-site-safe Next.js network toolbox for inspecting public IP/ASN/DNS/WHOIS/CDN/reputation data and running bounded checks against public internet targets only. Also ships a thin CLI (`cli/`) and a native Android wrapper app (`android/`).

Read with: `CONTRIBUTING.md` (patch rules, checks, AI disclosure), `design-principles.md` (UI source of truth), `README.md` (env vars, CLI, deployment). Write all UI copy source, code, docs and PR descriptions in English.

## Stack

- Package manager: **pnpm 10.34.9** (`pnpm-lock.yaml`, lockfile v9). Node: **24 LTS**, `engines` `>=24.22.2 <25` (`Dockerfile: node:24.22.2-alpine`, CI: `setup-node node-version: 24`). Toolchain pin rationale: `docs/dependency-maintenance.md`.
- `next 16.4.5`, `react 19.3.1`, `react-dom 19.3.1`, `typescript 6.0.3`
- `tailwindcss ^4.3.5` + `@tailwindcss/postcss ^4.3.5`, `zod ^4.6.7`, `vitest ^5.1.0`
- `eslint ^9.39.5` + `eslint-config-next 16.4.5`, `next-themes ^0.4.6`, `geist ^1.9.2`, `lucide-react ^1.70.0`, `sonner ^2.0.8`
- Import alias: `@/*` → repo root (`tsconfig.json` paths). Build is offline-safe (self-hosted Geist, no `next/font/google`).

## Commands (run from repo root)

```bash
pnpm install --frozen-lockfile  # CI install; local: pnpm install
pnpm dev                        # next dev → http://localhost:3000
pnpm lint                       # eslint .
pnpm typecheck                  # next typegen && tsc --noEmit
pnpm test                       # vitest run (node env, **/*.test.ts)
pnpm build                      # next build && node scripts/strip-client-maps.mjs
pnpm start                      # next start (PORT=3000)
pnpm cli <cmd> [target]         # HTTP-API client, needs a running server (cli/main.ts, Node type stripping)
pnpm icons                      # regenerate icons (scripts/generate-icons.mjs)
```

CI (`.github/workflows/ci.yml`, on PR + push to `main`): install → lint → typecheck → test → build → fail if any `.map` remains under `.next/static`. `android-ci.yml` runs only for `android/**` changes (Gradle `testDebugUnitTest`, `lintDebug`, `assembleDebug`, `node --test android/scripts/...`); `android-release.yml` builds signed releases from `android-v*` tags.

## Setup & test

1. `pnpm install --frozen-lockfile`, then `pnpm dev`.
2. No `.env` required to run; optional keys only enable extra providers: `IPINFO_TOKEN`, `ABUSEIPDB_API_KEY`, `GREYNOISE_API_KEY`, `HTTPBL_ACCESS_KEY`, `THREATFOX_AUTH_KEY`, `PUBLIC_ALLOWED_PING_PORTS=80,443,…`, `PRIVACY_CONTACT_EMAIL`, `PRIVACY_CONTROLLER_NAME`. Set `TRUSTED_PROXY_HEADERS=false` when exposed without a header-stripping proxy/CDN (otherwise forwarded headers could bypass per-IP rate limits).
3. Before pushing: `pnpm lint && pnpm typecheck && pnpm test` (same order as CI). `pnpm build` does not ignore TS errors. Turbopack symlink resolution issues locally → `pnpm exec next dev --webpack`.
4. Tests are unit-only (`vitest.config.mts`: `environment: "node"`, include `**/*.test.ts` — a `.test.tsx` file is never run); colocate as `*.test.ts` next to the module (e.g. `lib/network/target.test.ts`, `app/api/ping/route.test.ts`). Single file: `pnpm test <path> -t "<name>"`.
5. UI changes: also run the browser checks in `CONTRIBUTING.md` (`scripts/verify-browser.mjs`, `scripts/measure-client-js.mjs` against `PORT=3001 pnpm start`).

## Code style (follow this pattern)

All API routes guard in this order — rate-limit → zod `safeParse` → public-target assert → `apiOk`/`apiError` (real code from `app/api/dns/route.ts:9-137`):

```ts
export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "dns", { limit: 40, windowMs: 60_000 });
  if (limited) return limited;

  const parsedQuery = dnsQuerySchema.safeParse({ target: searchParams.get("target") });
  if (!parsedQuery.success) return apiValidationError(parsedQuery.error);

  try {
    const target = await assertPublicTarget(parsedQuery.data.target);
    hostname = target.hostname;
  } catch (error) {
    if (error instanceof TargetValidationError) {
      return apiError(error.code, error.message, error.status, error.details);
    }
    return apiError("invalid_target", "Please provide a valid public domain or IP.", 400);
  }
  return apiOk(payload);
}
```

Related conventions (repo-specific, not generic):

- Response envelope is always `{ ok: true, data }` / `{ ok: false, error: { code, message, details? } }` (`lib/api/response.ts`); default header `cache-control: no-store`.
- Client maps errors by `ApiClientError.code` via `getApiErrorMessage()` (`lib/api/error-message.ts`) — never match English message strings.
- Checkers are `"use client"` + `useToolLookup<T>({ buildApiUrl, buildHref, mapError, initialQuery })` (`hooks/use-tool-lookup.ts`); API returns codes/empty strings, UI translates. Pass `resultMessage` to `ToolSearchForm` so a finished lookup is announced to screen readers (Ping, ASN and `IpDisplay` keep their own live regions).
- Localization ships **one** language: the root layout resolves the request locale, calls `getI18nDictionaries()` (`lib/i18n-dictionaries.ts`) and wraps the app in `I18nProvider` (`components/i18n-provider.tsx`). Client components read `const { locale, core, tool, ui } = useI18n()`; server components may call `getTranslation` / `getToolTranslation` / `getUiCopy`. A client module must never import `lib/i18n`, `lib/tool-i18n`, `lib/ui-copy`, `lib/translations/*`, `lib/seo`, `lib/privacy` or `lib/terms` (each pulls the catalogs of all 26 languages into every page; the tool catalog alone is ~780 KB raw), nor the server-only `lib/i18n-dictionaries` and `lib/request-locale` — `lib/client-bundle.test.ts` fails the build if one does. Client-safe helpers: `lib/locale-config.ts`, `lib/locale-preference.ts`, `lib/site-config.ts`, `lib/global-error-copy.ts`, `lib/api/error-message.ts`, `components/shell/nav-config.ts`.
- `app/global-error.tsx` renders outside the layout, so it reads `lib/global-error-copy.ts` (a compact table that `lib/global-error-copy.test.ts` keeps identical to the catalogs).
- Identical concurrent lookups share one upstream fan-out via `createSingleFlight` (`lib/single-flight.ts`); results are still cached only by each route's own policy.
- Upstream memos use `createTtlCache` (`lib/ttl-cache.ts`) and bounded waits use `withTimeout` (`lib/async.ts`); never hand-roll another Map cache or timer race. Use `withAbort` for signal-bound waits. Fixed-provider body reads use `readBoundedText` (`lib/network/read-bounded-text.ts`), which distinguishes missing and oversized bodies. Cache state that tests must reset lives in a `lib/*-cache.ts` module with a `clear…ForTests` hook (route files may only export handlers). Toasts go through `notify()` (`lib/notify.ts`), never `sonner` directly.
- Styling follows `design-principles.md` (monochrome; colour only for status, the location point and flags, always paired with text). Use shadcn/Radix in `components/ui/` + `cn()` (`lib/utils.ts`) and semantic tokens in `app/globals.css` (`:root` / `.dark`); no hardcoded hex for status colors.

## Structure

```text
app/                  pages (Server Components: /, asn, cdn, check, dns, ping, reputation, whois, privacy-policy, terms-of-use) + API routes (/api/ip, /api/asn/[asn], /api/dns, /api/whois, /api/cdn, /api/ping POST, /api/reputation, /api/flag/[code]), sitemap.ts, robots.ts, manifest.ts
app/<tool>/page.tsx   headers() → resolveLocale() → createPageMetadata() → ToolPageShell + Checker
components/           *-checker.tsx, i18n-provider.tsx, page-transition.tsx (route enter/exit), shell/ (sidebar/nav/command-palette), ui/ (shadcn), asn/
hooks/                use-tool-lookup.ts (shared checker state machine: loading/error/result, URL sync, stale-guard), use-tool-query, use-picker-list, use-segment-highlight, use-shell-overlay
lib/                  api/ (response, rate-limit, client, error-message), network/ (target SSRF-guard, database-probes), reputation/, providers/ip-api.ts, cdn-detection.ts, connection-type.ts, dns-records.ts, whois.ts, asn.ts, command.ts, clipboard.ts, single-flight.ts, site-config.ts, locale-config.ts, seo.ts, i18n.ts, tool-i18n.ts, ui-copy.ts, i18n-dictionaries.ts (server-only catalogs)
scripts/              strip-client-maps.mjs (runs in build), generate-icons.mjs, verify-browser.mjs + verify-picker-browser.mjs + measure-client-js.mjs (production browser checks, see README)
cli/                  thin HTTP-API client (main.ts, args, commands, http, output, errors; tests in cli.test.ts) — never reimplement server logic here
android/              native Kotlin app (API 29+, hardened WebView + on-device diagnostics + updater); Gradle, own CI; see docs/android.md
docs/                 android.md, android-release.md, codebase-audit.md, dependency-maintenance.md, interface-review.md, seo-strategy.md
```

Entry points for common tasks: new route → `app/api/dns/route.ts` + `lib/network/target.ts`; new checker → `components/dns-checker.tsx`; nav → `components/shell/nav-config.ts`; SEO → `lib/seo.ts` + `app/sitemap.ts`.

## Git & PR workflow

- Branch: `main` is deployable. Create `fix/<slug>`, `feat/<slug>`, `chore/<slug>`, or `polish/<slug>` from `main`.
- Commits use prefix style seen in history: `fix(scope): …`, `feat(scope): …`, `chore(deps): …` (e.g. `fix(dns,ip-display): …`).
- Open PR to `main` with an English description; CI must pass (lint, typecheck, test, build, no client maps). Keep diffs minimal, no drive-by refactors.
- AI-assisted PRs must carry the model/agent disclosure header from `CONTRIBUTING.md` (exact model slug, never invented).
- Keep `pnpm-lock.yaml` in sync with `package.json` (CI uses `--frozen-lockfile`).
- Commit + push only when asked.

## Boundaries

Always do:

- Route every user-supplied host/IP/URL through `assertPublicTarget` / `assertPublicUrl` / `fetchPublicUrl` (`lib/network/target.ts`) and start every public route with `enforceRateLimit`.
- Validate all inputs with zod `safeParse` → `apiValidationError`; return `apiError` with the existing `ApiErrorCode` set.
- Keep `cache-control: no-store` on API responses and `export const runtime = "nodejs"` on Node-socket routes.

Ask first:

- Adding dependencies, env vars, external providers, or new public endpoints/tools.
- Changing rate limits, SSRF blocklists, timeouts, redirect/size caps, or caching behavior.
- Touching `Dockerfile`, `nixpacks.toml`, `next.config.mjs` (security headers/CSP live there), SEO/robots/sitemap behavior, or anything under `android/release/`, `android/contract/` or the Android signing/release workflow.

Never do:

- Commit secrets, tokens, or `.env` files (keys stay in env only; no key is hardcoded).
- Bypass target validation, rate limiting, or zod validation for network input; allow credentials in URLs.
- Edit generated output: `.next/`, `node_modules/`, `tsconfig.tsbuildinfo`, `next-env.d.ts`, `*.map`.
- Translate in API routes, match on English error messages client-side, add `/de/...` locale routes, use `next/font/google`, or hardcode status colors instead of tokens.
