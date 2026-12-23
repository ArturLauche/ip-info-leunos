# Contributing

English for product UI, code, docs, commit messages and PR descriptions. Keep the tone calm and factual.

## Rules that patches must keep

- Public targets only. Every user-supplied host, IP or URL goes through `assertPublicTarget` / `assertPublicUrl` / `fetchPublicUrl` in `lib/network/target.ts`. Never weaken the SSRF guard or allow credentials in URLs.
- Every public API route starts with `enforceRateLimit`, validates input with zod `safeParse` and answers through `apiOk` / `apiError` (`lib/api/response.ts`) with `cache-control: no-store`.
- API routes return error codes, never translated text. The client maps codes with `getApiErrorMessage()` (`lib/api/error-message.ts`).
- Client components never import the full translation catalogs (`lib/i18n`, `lib/tool-i18n`, `lib/ui-copy`, `lib/translations/*`, `lib/seo`, `lib/privacy`, `lib/terms`) or the server-only `lib/i18n-dictionaries` / `lib/request-locale`. `lib/client-bundle.test.ts` enforces this.
- No secrets, tokens or `.env` files in the repo. Provider keys are optional and read from the environment only.
- No `next/font/google`: the build must stay offline-safe (Geist is self-hosted).
- Ask before adding dependencies, env vars, external providers or public endpoints, and before changing rate limits, SSRF blocklists, timeouts, caching, security headers, `Dockerfile`, `nixpacks.toml` or `next.config.mjs`.

## How to work

1. Use Node 24 LTS and pnpm 10.34.9 (`engines` and `packageManager` in `package.json`).
2. `pnpm install`
3. `pnpm dev` (http://localhost:3000). No `.env` is needed; optional keys are listed in `README.md`.
4. Make a small change.
5. `pnpm lint && pnpm typecheck && pnpm test && pnpm build`

`package.json` and `pnpm-lock.yaml` must stay in sync. CI runs `pnpm install --frozen-lockfile`, which fails if they drift. Commit the lockfile with every dependency change. See `docs/dependency-maintenance.md` for pinned toolchain versions and temporary overrides.

CI (`.github/workflows/ci.yml`, on every PR and push to `main`) runs lint, typecheck, test and build, then fails if any `*.map` remains under `.next/static` (`scripts/strip-client-maps.mjs` removes them during `pnpm build`). The workflow needs no GitHub secrets.

Changes under `android/` also run `.github/workflows/android-ci.yml` (Gradle unit tests, lint, debug APK build and release-script tests). Releases come from `android-v*` tags; see `docs/android-release.md`.

UI changes must follow `design-principles.md` (monochrome, colour only for meaning, semantic tokens in `app/globals.css`, shadcn/ui primitives in `components/ui/`). `docs/interface-review.md` records verification coverage.

## Run and debug the test suites

Unit tests use Vitest in a Node environment (`vitest.config.mts`) and pick up every `**/*.test.ts` file. Tests sit next to the module they cover, for example `lib/network/target.test.ts` or `app/api/ping/route.test.ts`.

Narrow a failure by passing a file and an optional test-name filter, for example
`pnpm test lib/network/target.test.ts` or `pnpm test app/api/ping/route.test.ts -t "port"`.
Use `pnpm exec vitest` for watch mode.

`pnpm typecheck` runs `next typegen` before `tsc --noEmit`. Use it rather than a bare `tsc`, which misses the generated route types.

For browser checks, build and start production in a second terminal (`pnpm build`, then `PORT=3001 pnpm start`) and run
`node scripts/verify-browser.mjs http://localhost:3001` and
`node scripts/measure-client-js.mjs http://localhost:3001/dns`. Screenshots and results go to a temporary directory the script prints.

If Turbopack fails to resolve pnpm-symlinked packages locally, retry with `pnpm exec next dev --webpack` or `pnpm exec next build --webpack`.

The CLI (`cli/`, `pnpm cli <command>`) has its own tests in `cli/cli.test.ts`. Android tests run from `android/` with `./gradlew testDebugUnitTest`; see `docs/android.md`.

## AI agents and AI-assisted work

AI work is welcome, but it must be visible. Do not present generated code as
your own hand-written work.

- **Disclose the model.** Every pull request that was produced wholly or partly
  by an AI agent must state the **exact model slug** that wrote the code in the
  PR description, for example `Model: gpt-5.1-codex` or
  `Model: claude-sonnet-4.5`. The slug is the identifier the provider or harness
  actually reports, not a product name, a family name or a friendly label.
- **Name the agent, not just the model.** If a specific agent or harness ran
  the work (an IDE agent, a CLI agent, a review bot), say which one, plus its
  version if you know it.
- **State what it touched.** One line is enough: which files, areas or decisions
  the agent was responsible for.
- **List every model that contributed.** If several models touched the PR, name
  each one with the scope it covered. If the model changed mid-PR, note the
  switch and the commit or point where it happened.
- **Assume extra scrutiny.** The author of the PR stays responsible for every
  line: it has to follow `AGENTS.md`, pass the full check list above, and be
  reviewable by a human without guessing what the agent meant.
- **Never invent a slug.** If the exact model slug is unknown, write
  `Model: unknown` and explain why. A missing or fake disclosure is worse than
  an honest gap.

Example PR description header:

```text
Model: <provider/model-slug>
Agent: <tool or harness, version>
Scope: <what the agent changed>
Human review: yes/no
```
