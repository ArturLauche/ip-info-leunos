# IP Auskunft

IP Auskunft is a public-site-safe Next.js network toolbox for inspecting public IP metadata and running bounded checks against public internet targets.

## Features

- Show the visitor's public IPv4/IPv6 metadata, detected connection type, and reverse DNS. The address itself is part of the first HTML response, so it appears before JavaScript loads (and without JavaScript).
- Look up a public IP address or public domain at `/check`.
- Look up ASN profiles at `/asn` and `/asn/AS8881`, combining optional IPinfo ASN data, public RIPEstat routing data, and public PeeringDB peering data.
- Query DNS records (A, AAAA, CNAME, MX, NS, TXT, SOA, SRV, CAA) at `/dns`, including reverse (PTR) lookups for IP addresses.
- Query WHOIS/RDAP data at `/whois`.
- Cancel pending lookups, retry transient failures in place, and copy raw WHOIS, DNS, and Ping output.
- Detect common CDN and edge-provider signals at `/cdn`.
- Run guarded TCP, UDP, endpoint, and database reachability checks at `/ping`. TCP checks race all validated addresses of dual-stack hosts (Happy Eyeballs), and database deep links keep the database type (`db=`).
- Check IP reputation at `/reputation` against independent DNS blocklists (Spamhaus ZEN, SpamCop, Barracuda, DroneBL, blocklist.de), botnet C2 feeds (abuse.ch Feodo Tracker, Spamhaus DROP), GreyNoise scanner intelligence, and optional AbuseIPDB, Project Honey Pot http:BL, and ThreatFox data — with an evidence-based risk score that separates policy listings and network context from actual threat evidence.
- Jump between tools or deep-link a typed IP, domain, or ASN into the right tool from a Spotlight-style command palette (⌘K / Ctrl+K, or `/`).

## Public-Site Safety Model

The API routes are designed for public deployment. They validate inputs with `zod`, cap request bodies at 16 KiB (`/api/ping`), rate-limit requests in memory, enforce timeouts, and block targets that resolve to private, loopback, link-local, multicast, reserved, documentation, and cloud-metadata address ranges.

User-target HTTP connections and WHOIS referrals connect to validated IP addresses, while HTTPS keeps normal hostname and certificate checks. Each HTTP redirect is validated again. HTTP response limits cover both streamed and decompressed bytes, and deadlines remain active while reading the body. RDAP fallback allows up to three redirects and 256,000 response bytes within its six-second overall deadline.

Blocked examples include:

- `localhost`, `*.local`, and other internal-looking hostnames
- `127.0.0.0/8`
- `10.0.0.0/8`
- `172.16.0.0/12`
- `192.168.0.0/16`
- `169.254.169.254`
- `::1`, `fc00::/7`, and `fe80::/10`
- deprecated or non-global IPv6 ranges such as `::/96` (IPv4-compatible), `fec0::/10` (site-local), `64:ff9b:1::/48`, `3fff::/20`, and `5f00::/16`

Upstream answers are memoized per process with bounded TTL caches (`lib/ttl-cache.ts`), and identical concurrent lookups share one upstream request (`lib/single-flight.ts`). Failures and timeouts are never cached. API responses themselves stay `no-store`.

| Data | TTL |
| --- | --- |
| ip-api.com answers per address and language (shared by `/`, `/check`, and `/reputation`) | 60 s |
| DNS answers | 2 min |
| WHOIS/RDAP answers / IANA referral server per TLD | 5 min / 6 h |
| ASN provider results (fresh / serve-stale-on-error) | 60 s / 5 min |
| Reputation summaries / GreyNoise per IP | 10 min / 24 h |

Set `PUBLIC_ALLOWED_PING_PORTS` to a comma-separated list such as `80,443,5432` if a deployment should restrict the ping tool to specific ports. Endpoint checks apply this policy to each redirect destination.

Set `TRUSTED_PROXY_HEADERS=false` when the app is exposed directly, without a CDN or reverse proxy in front that strips client-supplied forwarding headers. The rate limiter normally derives the client IP from `cf-connecting-ip` / `true-client-ip` / `x-real-ip` / `forwarded` / `x-forwarded-for`, which are only trustworthy behind such a proxy; on direct exposure an attacker could rotate them to bypass the per-IP limits. With the flag set to `false`, all requests share one global bucket instead. Leave it unset on CDN-fronted deployments (e.g. Vercel), where those headers are set by the edge.

Set `IPINFO_TOKEN` to enable IPinfo ASN details on `/asn`. Without a token, ASN lookups still use public PeeringDB data when available.

Set `ABUSEIPDB_API_KEY` to enable AbuseIPDB abuse reports on `/reputation`. Without the key, the reputation tool still uses DNS blocklists, threat feeds, GreyNoise, and ip-api.com data.

Set `GREYNOISE_API_KEY` to a free GreyNoise Community API key for higher lookup limits on `/reputation`. Without a key, the GreyNoise Community endpoint is used unauthenticated (about 10 lookups per day); lookups are cached per IP for 24 hours, and the source simply reports its state when the quota is exhausted.

Set `HTTPBL_ACCESS_KEY` to a free Project Honey Pot access key (12 lowercase letters) to enable the http:BL DNSBL for web-abuse evidence (harvesters, comment spammers) on `/reputation`.

Set `THREATFOX_AUTH_KEY` to a free abuse.ch Auth-Key to enable ThreatFox IOC lookups on `/reputation`.

The reputation feature works without any of these keys; the optional sources then report "not configured" and the remaining sources still produce a verdict.

Set `PRIVACY_CONTACT_EMAIL` to the controller's contact address shown on the privacy page (`/privacy-policy`). No address is hardcoded in the repository; when the variable is unset the page renders a neutral "not configured" note instead of an email.

Set `PRIVACY_CONTROLLER_NAME` to the controller's identity (name / legal entity) named on the privacy page, as required by GDPR Art. 13(1)(a). It is deployment-specific and not hardcoded; when unset the page falls back to a neutral "operator of this site (identity available on request)" note.

## Datenschutz / GDPR

The app ships a bilingual (German/English) privacy policy at `/privacy-policy`, linked from the footer on every page. It documents the processing of IP addresses, the in-memory rate limiting, the external services that requests are forwarded to (including third-country transfers), the functional theme storage, and data-subject rights under the GDPR. The app sets no tracking cookies, runs no analytics, and stores no persistent request logs of its own.

## Tech Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4 with a token-based design system (light/dark via `next-themes`)
- shadcn/ui components on Radix primitives, Lucide icons, `sonner` toasts
- zod for request validation
- Vitest for focused unit tests

## Local Development

Use Node 24 LTS and pnpm 10.34.9, matching CI and the pinned `packageManager`.
See [dependency maintenance](docs/dependency-maintenance.md) for compatibility holds and security constraints.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

> **Windows + OneDrive note:** if the repository lives inside an
> OneDrive-synced folder, Turbopack (the default `next dev`/`next build`
> engine in Next 16) may fail to resolve pnpm-symlinked packages such as
> `@radix-ui/*`, even though lint, typecheck, tests, and webpack builds pass.
> This is a local-environment issue, not a repository issue. Use
> `pnpm exec next dev --webpack` / `pnpm exec next build --webpack` locally,
> or clone the repository outside OneDrive.

## Quality Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The build does not ignore TypeScript errors, and fonts are self-hosted via the `geist` package, so production builds work without network access.

The browser regression suite uses Chromium and deterministic API fixtures. Install its tooling outside the repository:

```bash
npm install --prefix /tmp/ip-info-browser-tools agent-browser@0.37.1
export PATH="/tmp/ip-info-browser-tools/node_modules/.bin:$PATH"
agent-browser install --with-deps
```

Start the production build in another terminal with `PORT=3001 pnpm start`, then run:

```bash
node scripts/verify-browser.mjs http://localhost:3001
node scripts/measure-client-js.mjs http://localhost:3001/dns
```

Browser checks cover lookup cancellation/races, request counts, navigation/history, repeated query parameters, Ping credentials/ports, localization, keyboard controls, and narrow layouts. Screenshots and results are saved to a temporary directory printed by the script. These fixtures verify the UI; API unit tests and live smoke checks exercise the server separately. The measurement script reports initial script sizes and a reproducible gzip estimate, excluding deferred code until requested.

See [the codebase audit](docs/codebase-audit.md) for the implementation plan, findings, measurements, and remaining deployment decisions.

## CLI

A thin command-line client for the HTTP API is included. It runs on Node 24 built-in type stripping — no extra dependencies, no build step.

### Prerequisites

- Node 24 LTS (matching the repository `engines` field)
- A running ip-info-leunos server (local via `pnpm dev` or `pnpm start`, or any deployed instance)

### Invocation

```bash
pnpm cli <command> [target] [options]
```

The CLI defaults to `http://localhost:3000`. Use `--base-url` to target a deployed instance.

### Commands

| Command | API route | Description |
| --- | --- | --- |
| `ip <ip-or-domain>` | `GET /api/ip?ip=…` | Public IP metadata (geo, ISP, proxy hints) |
| `dns <domain-or-ip>` | `GET /api/dns?target=…` | DNS records (A, AAAA, CNAME, MX, NS, TXT, SOA, SRV, CAA, PTR) |
| `whois <domain-or-ip>` | `GET /api/whois?target=…` | WHOIS/RDAP registration data |
| `asn <asn>` | `GET /api/asn/<asn>` | ASN profile (accepts `AS8881` or `8881`) |
| `cdn <url-or-domain>` | `GET /api/cdn?target=…` | CDN and edge-provider detection |
| `ping <host> --port <port>` | `POST /api/ping` | TCP reachability check |
| `reputation <ip>` | `GET /api/reputation?ip=…` | IP reputation across blocklists and threat feeds |

### Global options

| Option | Default | Description |
| --- | --- | --- |
| `--base-url <url>` | `http://localhost:3000` | Server URL. Only `http://` and `https://` without embedded credentials are accepted. |
| `--json` | off | Write only machine-readable JSON to stdout. |
| `--timeout <ms>` | `30000` | HTTP request deadline in milliseconds (1–300000). |
| `--help` | — | Show usage information. |
| `--version` | — | Print the CLI version. |

### Ping options

| Option | Default | Description |
| --- | --- | --- |
| `--port <port>` | required | Target port (1–65535). |
| `--mode <mode>` | `tcp` | `tcp`, `udp`, or `eb` (HTTP endpoint check). |
| `--probe-timeout <ms>` | `3000` | Server-side probe timeout (500–10000 ms). |

### Examples

```bash
pnpm cli ip 8.8.8.8
pnpm cli dns example.com
pnpm cli whois example.com
pnpm cli asn AS8881
pnpm cli cdn example.com
pnpm cli ping example.com --port 443
pnpm cli ping example.com --port 53 --mode udp
pnpm cli reputation 8.8.8.8
pnpm cli ping --help
pnpm -s cli dns example.com --base-url https://your-deployment.example --json
```

### Output behavior

The default view shows a summary for each command. For example, a TCP check might print the following result.

```text
  PING  example.com

  Result     Passed
  Mode       TCP
  Port       443
  Remote IP  172.66.147.243
  Latency    39 ms
  Details    TCP connection established.
```

- Run `pnpm cli <command> --help` for syntax and examples. Use `pnpm -s cli` to hide pnpm’s script banner. The CLI disables color when output is redirected or `NO_COLOR` is set.
- For scripts, use `pnpm -s cli ip 8.8.8.8 --json`. The `-s` flag keeps pnpm’s own logs out of stdout. The CLI writes the complete unwrapped payload, including details omitted from summaries, and sends errors to stderr.
- A completed ping can report a failed probe or no response. Exit code 0 means the API request succeeded. Inspect the result to determine reachability.

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Network, HTTP, timeout, or API failure |
| `2` | Command usage error (missing argument, invalid flag, bad URL) |

### Limitations

- The selected server enforces public target restrictions (private, loopback, link-local, and reserved ranges are blocked) and per-IP rate limits. The CLI validates command syntax locally for fast feedback, but the server remains authoritative for all security and input validation.
- Provider API keys (`IPINFO_TOKEN`, `ABUSEIPDB_API_KEY`, etc.) remain server-side. The CLI never requires or transmits them.
- The ping command supports `tcp`, `udp`, and `eb` modes. Database-mode probes with authentication are not exposed through the CLI to avoid passing credentials on the command line.
- The CLI is a thin HTTP client. It does not reimplement any server-side network logic (SSRF guards, rate limiting, caching, timeouts).

## Android App

`android/` contains a native Android app (Kotlin, API 29+) that shows this website in a hardened WebView and adds on-device network diagnostics and an updater for APKs published on GitHub Releases. It does not change the web app or its API. See [docs/android.md](docs/android.md) for architecture, build and test commands, and [docs/android-release.md](docs/android-release.md) for signing and the release process. Android CI only runs for changes under `android/`; releases are built from `android-v*` tags.

## Deployment

This app is not purely static because the tools use server-side API routes. Deploy it to a Node-capable target such as Vercel, Railway, Render, Fly.io, or Docker/VPS.

## External Providers

- `ip-api.com` for IP metadata
- `ipinfo.io` ASN API for optional ASN identity, prefix, RPKI, peer, upstream, and downstream data when `IPINFO_TOKEN` is configured
- `stat.ripe.net` public API for free ASN holder, announced prefix, and RIS routing-neighbour data
- `peeringdb.com` public API for ASN network profiles, IX presence, facilities, and peering policy data
- `api64.ipify.org` for primary client-side IPv6 discovery
- `checkip.amazonaws.com` as a client-side IP discovery fallback
- `rdap.org` as WHOIS fallback
- `zen.spamhaus.org` DNSBL (SBL/CSS/XBL/PBL/BCL return codes) and the free `drop_v4.json`/`drop_v6.json` feeds (cached server-side, refreshed at most hourly per Spamhaus terms) for IP reputation
- `bl.spamcop.net` and `b.barracudacentral.org` DNSBLs for email reputation
- `dnsbl.dronebl.org` (DroneBL) for drones, compromised hosts, and open proxies
- `bl.blocklist.de` DNSBL and `api.blocklist.de` HTTP API for recent attack reports (SSH brute force, mail attacks, web scans)
- `feodotracker.abuse.ch` botnet C2 IP feed (cached server-side, refreshed every 15 minutes; the queried IP is never sent to abuse.ch for feed-based checks)
- `api.greynoise.io` Community API for Internet-wide scanner context (unauthenticated or with a free `GREYNOISE_API_KEY`)
- `api.abuseipdb.com` for abuse confidence scores and report counts (optional key)
- `dnsbl.httpbl.org` (Project Honey Pot) for harvester/comment-spammer evidence (optional key)
- `threatfox-api.abuse.ch` for IOC/botnet C2 lookups (optional key)

PeeringDB data is public and user-maintained, so it may be incomplete when a network does not maintain a PeeringDB profile. IPinfo ASN details may require an appropriate IPinfo plan for the configured token.
PeeringDB describes network peering policy and presence; BGP-style routing neighbours are sourced from RIPEstat RIS data and may be directional observations rather than contractual peer/upstream/customer records.

## License

MIT — see `LICENSE.txt`.
