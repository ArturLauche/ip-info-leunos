# AGENTS.md — ip-info-leunos

Public-site-safe Next.js 16 network toolbox (IP/ASN/DNS/WHOIS/CDN/reputation/ping) that only touches public internet targets. Also ships a thin CLI (`cli/`) and a native Android wrapper (`android/`). Use `ls`/`rg` to find files; this file only lists what you can't discover.

More detail: `CONTRIBUTING.md` (patch rules, browser checks, AI disclosure), `design-principles.md` (UI source of truth), `README.md` (env vars, CLI, deployment), `docs/` (Android, dependency maintenance). Everything (UI copy source, code, docs, PRs) is English.

## Commands (repo root, Node 24 + pnpm 10.34.9)

```bash
pnpm install --frozen-lockfile   # CI install; lockfile must match package.json
pnpm dev                         # http://localhost:3000
pnpm lint                        # eslint .
pnpm typecheck                   # next typegen && tsc --noEmit
pnpm test                        # vitest run (**/*.test.ts only)
pnpm test lib/network/target.test.ts -t "<name>"   # single file / test
pnpm build                       # next build + strip client source maps
pnpm cli <cmd> [target]          # HTTP-API client; needs a running server
pnpm icons                       # regenerate icons
cd android && ./gradlew testDebugUnitTest lintDebug assembleDebug   # Android (android/** only)
```

Before pushing: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` (CI order). UI changes also need the browser checks in `CONTRIBUTING.md` (`scripts/verify-browser.mjs`, `scripts/measure-client-js.mjs` against `PORT=3001 pnpm start`).

## Hard invariants

- **Public targets only.** Every user-supplied host/IP/URL goes through `assertPublicTarget` / `assertPublicUrl` / `fetchPublicUrl` (`lib/network/target.ts`). Never weaken the SSRF guard or allow credentials in URLs.
- **API route order:** `enforceRateLimit` → zod `safeParse` (→ `apiValidationError`) → public-target assert → `apiOk` / `apiError` with an existing `ApiErrorCode`. Envelope `{ ok, data | error: { code, message, details? } }`, `cache-control: no-store`, `export const runtime = "nodejs"` on socket routes. Copy `app/api/dns/route.ts`.
- **API returns codes, never translated text.** Client maps `ApiClientError.code` via `getApiErrorMessage()` (`lib/api/error-message.ts`); never match English strings.
- **Client translation bundle boundary.** Client modules must never import `lib/i18n`, `lib/tool-i18n`, `lib/ui-copy`, `lib/translations/*`, `lib/seo`, `lib/privacy`, `lib/terms` (pulls all 26 languages, ~780 KB) or server-only `lib/i18n-dictionaries` / `lib/request-locale`. Client code uses `useI18n()`. `lib/client-bundle.test.ts` enforces this.
- **No secrets** (`.env`, tokens, keys) in the repo; provider keys are optional env vars only.
- **No `next/font/google`** — build must stay offline-safe (Geist is self-hosted).
- Reuse helpers instead of hand-rolling: `createTtlCache` (`lib/ttl-cache.ts`), `withTimeout`/`withAbort` (`lib/async.ts`), `createSingleFlight`, `readBoundedText`, `notify()` (never `sonner` directly), `useToolLookup` for checkers. Route files may only export handlers; resettable cache state lives in `lib/*-cache.ts` with a `clear…ForTests` hook.
- Styling: monochrome per `design-principles.md`, semantic tokens in `app/globals.css`, colour only for status (always paired with text); no hardcoded status hex.
- `cli/` is a thin HTTP client — never reimplement server logic there.

## Gotchas

- `engines` is `>=24.22.2 <25`; another Node major fails install/CI.
- Vitest only matches `**/*.test.ts` in a node env — a `.test.tsx` file is silently never run. Colocate tests next to the module.
- `TRUSTED_PROXY_HEADERS=false` is required when exposed without a header-stripping proxy/CDN, otherwise forwarded headers bypass per-IP rate limits.
- CI fails if any `.map` remains under `.next/static` after `pnpm build`; don't disable `scripts/strip-client-maps.mjs`.
- `pnpm build` does not ignore TS errors.
- Turbopack symlink issues locally → `pnpm exec next dev --webpack`.
- `app/global-error.tsx` renders outside the layout; it reads `lib/global-error-copy.ts` (kept in sync by its test).
- Never edit generated output: `.next/`, `tsconfig.tsbuildinfo`, `next-env.d.ts`, `*.map`.

## Ask first

- New dependencies, env vars, external providers, or public endpoints/tools.
- Rate limits, SSRF blocklists, timeouts, redirect/size caps, caching.
- `next.config.mjs` (security headers/CSP), `Dockerfile`, `nixpacks.toml`, SEO/robots/sitemap behaviour.
- Anything in `android/release/`, `android/contract/`, Android signing, or `android-release.yml`.

## PRs

Branch `fix|feat|chore|polish/<slug>` from `main`; commits like `fix(scope): …`. Minimal diffs, no drive-by refactors. AI-assisted PRs need the disclosure header from `CONTRIBUTING.md` (exact model slug, never invented). Commit/push only when asked.
