# IP Info interface review

Baseline 511704d. Next.js with Radix, Tailwind, Sonner and self-hosted Geist. The native shell uses Material 3 and loads the deployed site. The baseline web suite passed 801 tests. Web captures use deterministic responses and reserved IP addresses. Native checks use a separate Android virtual device.

## Working design

Keep the fixed navigation on wide screens. Use a 224 px rail, one aligned content column and a compact title. The previous layout repeated the globe four times and put the first detail below 618 px at 1440 × 950 with proxy hints. Show the address first, geolocation alongside, then the connection and full-width warning. Keep ambiguous signals distinct from a confirmed proxy. At small widths switch to one reading column.

    Brand   | Page title                       Related action
    Search  | Address and copy                 Location plot
    Tools   | Connection                       Reputation
            | Proxy observations (if any)
            | Location                         Network
    Locale  | Browser                          Device

For other tools, the query and its result share a start edge. The empty view explains the input. Legal pages use a single reading measure. Geist Sans carries labels and prose, Geist Mono carries addresses and protocol output. Use #ffffff and #0a0a0a for the canvas, #171717 and #ededed for ink, #e5e5e5 and #2b2b2b for dividers. Reserve colour for signals and geolocation.

## Web coverage

The last column distinguishes browser checks using fixture data, unit rendering and source review. A row about a conditional surface only claims the states named in that column.

| Surface and states | Visual treatment | Motion decision | Evidence |
| --- | --- | --- | --- |
| Desktop shell, selected tool, skip link and legal footer | Fixed rail, sentence-case groups, focusable bypass and one title band | Keep the moving active fill. Suppress sliding on keyboard focus | Desktop renders and history traversal |
| Phone header, drawer and watch | Compact brand, dedicated actions, scrollable navigation, safe insets | Side-aware sheet, 240 ms in and 120 ms out | Phone menu, watch and round-display emulation |
| Horizontal and vertical folds | Respect segment dimensions and stack readings on narrow panels | Reflow directly, without animating a hinge change | Three simulated postures, segment bounds, RTL dialogs and CSS review. No physical foldable |
| Command dialog, page and action results, empty filter | Single named search field, keyboard hints and visible close control | Instant panel and scrim. Load the chunk on demand | Shortcut, filter, Escape, focus restoration, outside click and navigation |
| Language dialog and change announcement | Named filter, native names, selected row and clear empty space | Brief centered entry, immediate filtering | Empty filter, German selection, reload and nested keyboard focus return |
| Theme menu | System, light and dark radio items with a visible selection indicator | Scale from the Radix trigger origin | Checked state, mobile selection, nonmodal dismissal and theme persistence |
| Route transition and history | Keep the live page in place | Remove full-page entry. Only the previous visible header fades for 100 ms. Make it inert, strip duplicate IDs and clear it on cancellation | Rapid changes, paused or disabled animations, query and hash changes, offscreen header, history, reduced motion |
| My IP and IP lookup | Address labels, inline copy, local dotted mask, connection row and reputation link | Static readings, no animated location marker | Dual stack, long IPv6, missing coordinates and repeated queries |
| Proxy hints, location and network | Confidence and expandable reasons separated from connection type. ASN link stays on the reading | Native disclosure. No auto-expanding warning | Collapsed and expanded hints, missing values |
| Browser, device and fingerprint | Digest grouped into eight selectable chunks and one accessible value | Keep the same grid while loading. Remove reveal sequence | Browser screenshot and unit checks for loading, available and unavailable values |
| Shared search, busy, cancellation, error and retry | Labeled field, compact ASN mode, stable skeletons, translated alert and live announcements | Delay spinning by 180 ms, leave skeletons static | Loading, aborted lookup, stale response, translated error and retry |
| Copy, confirmation and failure | Keep the label and swap only the glyph. Use the shared notification queue | Local confirmation, 2 s reset. Changing data invalidates earlier attempts | Address and filtered DNS copy, outdated feedback, unit tests |
| DNS | Address strip, filter, fixed table, warning notes and raw JSON | Move only the selected filter. No per-row effects | TXT concatenation, filters, copy and long records |
| WHOIS | Paired fields, fallback note, nameservers, raw output and copy | Immediate disclosure | Populated example and raw-output control |
| CDN | Detection, reachability, confidence and status grouped above supporting records | No animated verdict or stagger | Detected and unreachable fixtures, outcome tests |
| Ping | Mode tabs, contextual fields, database selector, authentication switch and result | Local grid disclosure. Inactive panels are inert. Preserve native tab keys | TCP fixture, explicit port, authorization, selector focus and rapid switch reversal. No external probes |
| Reputation | Verdict, coverage, network context, sources and four evidence filters | Direct tab updates and explicit disclosure for extra sources | No-match and mixed-evidence fixtures, expanded sources |
| ASN query, missing data and examples | Example links, quiet compact toolbar, matching skeleton and recoverable error | Reuse the toolbar during lookup | Invalid input, sparse data and unknown ASN |
| ASN summary and routing | Identity above metrics, source status in text and shape, named relationship links | Stable numbers and static comparison bars | Routing, pathname changes and source status |
| Prefixes, peering, exchanges and facilities | Tables on wide screens, cards and sort control on small screens. Preserve unknown values | Measured tab underline, instant sorting and expansion | Tab and sort checks, unit render checks |
| Source diagnostics | Optional fourth tab, cache, warnings and response time | Static relative bars | Source flag and tab capture |
| Privacy, terms and 404 | Constrained reading measure and distinct home recovery action | Static | Browser routes and responsive checks |
| Route and global errors | Retry within the shell or an independent high-contrast document if the layout fails | Immediate recovery | Injected route failure and successful retry. Isolated global error document and reset in three languages |

## Android coverage

The WebView loads the configured remote site. Building an APK does not publish local web changes. Native views use Material components and system animation settings.

| Surface | Visual treatment | Motion and state handling | Verification boundary |
| --- | --- | --- | --- |
| Splash, WebView, system bars | Neutral startup background, sampled chrome and matching foreground | Retain platform splash and page progress | Theme sampler and palette tests, rotation, return from Settings and WebView lifecycle checks |
| Floating menu and offline panel | 48 dp button, compact retry and readable message | Native hide/show on scroll, keyboard and connectivity changes | Offline capture, connectivity loss and recovery test, plus source review for scroll and keyboard states |
| Quick menu | Scrollable groups, optional update row and dividers | Material bottom sheet and ripple | Menu launch test and conditional row review |
| Diagnostics | Compact toolbar, section headings, selectable technical values, distinct unavailable text and notice actions | Retain list diffing and platform feedback | Light and dark captures, instrumented overview, Wi-Fi disclosure, clipboard checks and presenter tests |
| Update settings and progress | Outlined groups, primary action, retry, cancellation, metered and restart notes | Retain native progress and update state transitions | Settings in light and dark modes, unit tests and ten on-device updater checks including verification, scheduling and opt-out |
| Permissions and preferences | Status text beside each permission flow, switches and full-width actions | Native switch, confirmation dialog and operating-system prompts | Denied state, explanatory dialog and granted location in the emulator. Location permissions revoked after the test |
| Privacy, storage, notifications and About | Clear hierarchy for destructive confirmation, links, versions and attribution | Keep Material dialogs, snackbars and system notifications | About in both themes. Resource and code review for clearing data and notifications |

## Review method and findings

The design review used [Anthropic frontend design](https://github.com/anthropics/skills/tree/main/skills/frontend-design), [Emil Kowalski’s skills](https://github.com/emilkowalski/skills) and the [Vercel guidelines](https://vercel.com/design/guidelines). The motion review retained spatial selection cues and removed repeated data entrances. [Geist](https://vercel.com/geist), [Linear](https://linear.app) and [Figma](https://www.figma.com) informed scale, navigation density and focus. [IPinfo](https://ipinfo.io/) and [RIPEstat](https://stat.ripe.net/) informed the separation of identity from network evidence. Some remote pages timed out during interactive inspection. The dotted mask uses public-domain Natural Earth land samples. It loads locally and sends no coordinates to a map service.

### What changed after rendering

- At 1440 × 950, the start of the Location and Network panels moved from about 618 px to 466.25 px in the dual-stack example. The baseline showed the hint explanation inline. The revised view keeps the summary visible and opens the explanation on demand. The two captures compare default states. The original was a development render and the revised capture used a production build.
- Narrow German labels exposed clipping inside the credential disclosure. The grid now allows a zero-width minimum and enough room for the focus outline. Country names and codes share a full row when the ASN summary is narrow. ASN tables respond to container width.
- Keyboard checks found that dismissing the language dialog or command palette could drop focus onto the document. The language button now uses Radix’s trigger. The command palette remembers its origin and releases it on navigation. A browser regression covers the query field and locale trigger.
- The theme menu is nonmodal. The database selector temporarily removes the background shell from tab order. Escape and selection both restore the trigger. Dismiss buttons measured 44 × 44 CSS px with touch input in German and Arabic.

### Production web verification

Node 24.24.0 with pnpm 10.34.9 on Windows. Lint, type generation, TypeScript, all 801 Vitest tests in 72 files with one worker, and the production build passed. Next generated 21 of 21 pages and no client source maps remained. An earlier loaded run hit timing failures. The final runs used unchanged thresholds.

For this review, Chrome received pages and assets from the Next production handler through in-memory requests. External API responses were fixtures. No listening port was opened. An external Playwright adapter used explicit language headers without an overriding browser locale. This checks the UI and its requests independently of upstream providers, a deployed server or a reverse proxy.

| Exercise | Scope and observation |
| --- | --- |
| Browser regressions | 28 checks including history, query drafts, stale results, retry, DNS copy, explicit Ping ports, locale headers, keyboard focus, modal exit, theme selection, touch targets and reduced motion. Two Ping authorization cases also passed separately. |
| Keyboard and interruption | 12 checks including rapid reopen, switch reversal, 11 arrow-key tab changes, three toast dismissals and nested focus return. Eight English and Arabic overlay checks at 390 and 1320 px exercised Tab containment, outside clicks and scroll unlock. |
| Translation | A populated DNS lookup rendered with each of the 26 locale cookies. German selection persisted on reload. German WHOIS fallback text was verified with an explicit language header. |
| Width and layout | Home, lookup, DNS, WHOIS, CDN, Ping, ASN, reputation, legal and missing routes at 320 px in German, 390 px in Arabic and 768 px in English. Additional round-screen and narrow checks used browser emulation. |
| Hinge geometry | Three simulated postures across IP, ASN, DNS, Ping and reputation. Both language and command panels stayed within their designated segment in English and Arabic book mode and English laptop mode. The check kept the display feature active during capture. |
| Automated accessibility | 28 axe scans across English light desktop and selected German dark mobile pages and tabs, plus 10 scans of overlays and exceptional states, returned no violations for the selected WCAG A/AA tags. Manual screen-reader use, physical foldables, Safari and Firefox remain unverified. |
| Recovery | Invalid fixture data triggered the route boundary. Retry restored a valid result. The standalone global boundary rendered in a separate harness using the build’s fonts with German, Arabic and English copy. The reset callback fired. A full root-layout crash was not induced. |

### Performance sample

Chrome at 1360 × 900 opened the command palette over a DNS result, typed “whois” and dismissed with Escape. Each row below covers two runs after refinement. The measurements include open, typing and close. CPU throttling is a simulation. These short samples do not establish a device-wide frame-rate guarantee.

| DNS rows | CPU slowdown | Median frame gap | 95th percentile per run | Tasks over 50 ms | Unexpected layout shift |
| --- | --- | --- | --- | --- | --- |
| 3 | 1× | 17 ms | 18 / 17 ms | None | 0 |
| 3 | 3× | 17 ms | 20 / 26 ms | One at 112 ms | 0 |
| 320 | 1× | 17 ms | 19 / 18 ms | None | 0 |
| 320 | 3× | 17 ms | 26 / 44 ms | None | 0 |

Profiling isolated repeated style calculation while Radix changed inherited body properties. The app keeps scrollbar compensation on the body and stable pointer handling below full-screen scrims. Over the 320-row table, closing the dialog took 63–82 ms of style calculation before this adjustment and 4–5 ms after it across five unthrottled cycles. Typing took 1–2 ms of style calculation per sequence after the change. The two 3× CPU samples previously spent 560 and 578 ms on style recalculation across the whole interaction, versus 54 ms in each final sample.

Slow frames remain possible. A separate five-cycle run observed a 215 ms long animation frame around warm-up. After forced collection, cycles three and five both retained one document, 2,353 DOM nodes and 528 listeners. Used JS heap rose from 7.40 MB to 7.46 MB between those samples. This is a short retention check only. Battery usage and long sessions on physical hardware were not measured.

### Android build evidence

Gradle built the debug and instrumentation APKs with JDK 17 and compile SDK 37. Android lint reported zero errors and six warnings. Five concern dependency versions. One flags the tinted section heading in the diagnostic list as possible overdraw. That background marks a group of readings. The app uses its existing signing and updater boundaries.

The two Android unit configurations each reported 201 passes and one conditional skip across 23 suites. Their union covers all 202 distinct tests. The metadata run used a contract fixture and the ordinary run covered the pinned release identity. Palette tests cover all 256 grays and six saturated colors. A separate JVM sweep verified at least 4.5:1 contrast for foreground, muted text and button labels across all 16,777,216 opaque sRGB backgrounds.

The release-script suite passed 16 cases in a temporary LF copy with Windows tool invocation adaptations. The remaining keystore case passed separately with Git for Windows utilities available. These checks do not constitute a production release or a signed upgrade trial.

The v2-verified debug package is `com.leunos.ipinfo.debug`, version `1.0.0-debug`, min SDK 29, target SDK 37. Its updater is disabled. The WebView continues to open [the configured website](https://ip-info.leunos.com/). The browser previews use the changes in this branch.

### Android device verification

A dedicated Android 15 emulator (API 35, 720 × 1280 px, 320 dpi) ran the debug APK and its test package. In an early run, disabling Wi-Fi and mobile data interrupted the host ADB session. The guest reported two failed UI assertions and six unmet network assumptions. Running the same test runner inside the emulator let it keep the instrumentation session alive through the network transition. The final combined run passed all 25 tests in 176 seconds. All 25 returned status 0, with no skips or changes to assertions.

| Suite | Passing | Scope |
| --- | ---: | --- |
| Main activity | 7 | WebView configuration, startup, user agent, Safe Browsing opt-in, rotation, returning from Settings and opening the quick menu |
| Offline behavior | 1 | Connectivity events, offline actions, network restoration and recovery |
| Diagnostics | 7 | Snapshot, connection summary, local address classification, denied and granted location access, permission rationale and copying |
| Updater | 10 | State persistence, scheduling, opt-out, metering, installed package checks, signer checks and install permission |

A separate screenshot run captured eight frames. The light and dark Settings, About and Diagnostics screens were inspected at 360 dp width. The main activity frames included the deployed site in progress and an incomplete load. They do not establish the appearance of this branch inside the WebView. A separate offline capture showed the retry, diagnostics and settings actions. The quick menu was checked functionally. The review excluded network readings from the shared captures.

After verification, Wi-Fi and mobile data were enabled, night mode was back to light and both location permissions granted during the test were revoked. This local run did not cover the API 29 and 36 CI images or a same-signature upgrade.
