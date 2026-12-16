# Design Principles — IP Auskunft

This document describes the design language of **IP Auskunft** and the rules for
extending it. It is the source of truth for visual and interaction decisions;
implementation details live in `app/globals.css` (tokens), `components/ui/`
(primitives), and `components/shell/` (app shell).

> TL;DR — A monochrome, Vercel-style console. Black-and-white chrome on a
> true-neutral grey scale, **colour reserved for meaning**, compact
> spacing, strong typographic hierarchy, and one consistent set of
> accessible shadcn/ui components. Read the [interface review](docs/interface-review.md) for verification coverage and measured limits.

---

## 1. Philosophy

- **Calm and professional.** The product is a network toolbox for
  developers and operators. Clarity and readability beat decoration.
- **Monochrome by default.** The interface is black, white, and grey. The brand
  does not own a colour — emphasis comes from contrast, weight, and space.
- **Colour means something.** Use colour for status, the single location point and
  country flags. Pair each of these with a text value.
- **Structure over ornament.** Consistent cards, borders, and spacing create a
  scannable hierarchy. Avoid gradients, glows, and shadows-as-decoration.
- **One system.** Every surface is built from the same tokens and the same
  component primitives. No bespoke one-off styling.

---

## 2. Colour & theming

### Token model

All colour is expressed through semantic CSS variables defined in
`app/globals.css`. Light values live under `:root`, dark values under `.dark`,
and both are exposed to Tailwind via the `@theme inline` block (e.g.
`bg-background`, `text-muted-foreground`, `border-border`). The palette is
neutral, with separate tones for text, dividers, fields and the map mask.

| Token | Role |
|-------|------|
| `background` / `foreground` | Page surface and primary text |
| `card` / `card-foreground` | Raised panels |
| `popover` / `popover-foreground` | Overlays (menus, selects, tooltips) |
| `primary` / `primary-foreground` | Highest-emphasis action — **dark in light mode, pale in dark mode** |
| `secondary`, `muted`, `accent` | Neutral fills, subdued text, hover surfaces |
| `border`, `input`, `ring` | Hairlines, field borders, focus ring |
| `sidebar-*` | The app shell surface and its accents |

### The monochrome rule

- **Chrome is grey-scale only.** Brand mark, navigation, icon tiles, buttons,
  focus rings, progress bars, and decorative badges use `background`,
  `foreground`, `muted`, `secondary`, and `primary` — never a hue.
- The primary action uses a **dark** fill in light mode and
  a **pale** fill in dark mode (`bg-primary text-primary-foreground`).
- Icons are monochrome (`text-foreground` / `text-muted-foreground`, or
  `text-primary` on a subtle `bg-primary/10` tile).

### Semantic state colours

Four tokens carry status in both themes. A location dot reuses the green
tone as a locator. It conveys no trust or safety rating.

| Token | Meaning | Examples |
|-------|---------|----------|
| `success` (green) | Healthy / passing | Low risk, clean blacklist, RPKI valid, "complete" data |
| `destructive` (red) | Failure / danger | High risk, listed, RPKI invalid, source error, errors |
| `warning` (amber) | Caution / attention | Threat categories, partial data, record-lookup notes |
| `info` (blue) | Neutral information | Disclaimers, advisory notes |

Rules:

- Use the **`Badge`** and **`Alert`** variants (`success` / `warning` / `info` /
  `destructive`) rather than raw Tailwind palette classes — they adapt across
  themes automatically.
- Descriptive (non-state) labels stay neutral. A connection "Hosting" flag or an
  ASN "isp/hosting" type is `secondary`, not coloured — it describes, it does not
  warn.
- Never hardcode hex values or raw palette colours (`text-emerald-300`,
  `#2dd4bf`) for status. They break one of the two themes. Use the tokens.

### Theming mechanics

- `next-themes` drives light/dark via a `class` on `<html>`; default is **dark**.
- `ThemeProvider` wraps the app in `app/layout.tsx`; `<html>` carries
  `suppressHydrationWarning`. The theme toggle is `components/mode-toggle.tsx`
  (Light / Dark / System).
- Keep `viewport.themeColor` (in `app/layout.tsx`) and `app/manifest.ts` in sync
  with the `background` token hex.

---

## 3. Typography

- **Typeface:** Geist Sans for UI, Geist Mono for technical values. Both are
  self-hosted via the `geist` package — never import `next/font/google` (it
  breaks offline builds).
- **Monospace = data.** IP addresses, ASNs, prefixes, ports, DNS values,
  hostnames, and raw output use `font-mono`. Labels and prose use the sans.
- Use semibold page titles at 22–26 px. Group headings use 14–16 px and
  secondary labels use 12–13 px in sentence case.
- Numeric tables and stats use tabular figures. Keep technical strings isolated
  left-to-right and allow unbroken identifiers to wrap.
- Policy pages use a shared 48 rem column with 15 px prose and 28 px leading.

---

## 4. Layout, spacing & shape

- Cards use the 8 px base radius. Controls use 6 px, compact tags 4 px.
- The centred tool column uses `max-w-6xl` and `px-4 sm:px-6 lg:px-10`.
- Start with a 16 px gap between groups, 8–12 px between controls and a
  1 px divider for related readings. Keep cards flat. Reserve depth for overlays.
- The address panel pairs text with a local land mask and a single location
  point. The point is supplementary. Always show available data as text, too.

---

## 5. Components

- The component library is **shadcn/ui (New York)** on Radix primitives, in
  `components/ui/`. Compose from these — do not re-create buttons, inputs,
  tables, dialogs, etc.
- Merge classes with `cn()` from `lib/utils.ts` so token overrides resolve
  predictably.
- **Button hierarchy:** one `default` (primary) action per view; `outline` or
  `secondary` for secondary actions; `ghost` for low-emphasis/icon actions;
  `link` for inline navigation. Destructive actions use the `destructive`
  variant.
- **Cards** are the primary container. Headings sit on a `border-b` with a
  `bg-muted/50` tint when a panel needs a titled header (see `ResultPanel`).
- **Tables** (`components/ui/table.tsx`) for tabular data on desktop; on mobile,
  collapse wide tables into stacked cards (see the ASN IX / facility sections).
- **Forms:** every input has a `Label`; use `Select`, `Switch`, `Tabs`, and
  `ToggleGroup` instead of bespoke controls. Inputs are full-width within their
  grid cell.
- Shared building blocks: `ToolSearchForm`, `ResultPanel`, `ErrorPanel`,
  `EmptyState`, and `components/asn/show-more-button.tsx`.

---

## 6. Navigation & shell

- `ToolPageShell` provides the frame for every tool page: a fixed **sidebar** on
  desktop and a sticky top bar with a slide-out **Sheet** on mobile.
- Navigation is data-driven from `components/shell/nav-config.ts`, grouped into
  **Overview** and **Diagnostics**. Add a tool by extending the config — never
  hardcode links in pages.
- The 224 px sidebar marks the current link with a neutral fill, stronger
  type and `aria-current="page"`. The sheet uses the same navigation groups.
- Tools have a title and concise subtitle. The home title drops the icon and
  shares the row with a lookup shortcut on wide screens.

---

## 7. States

Every data view designs for four states explicitly:

- **Loading:** `Skeleton` placeholders that mirror the real layout — never a
  bare spinner for whole-page loads. Inline actions show a spinner + label.
- **Empty** views pair an input hint with a decorative network diagram
  when there is enough horizontal space.
- **Error:** `ErrorPanel` (an `Alert` with the `destructive` variant). Messages
  are resolved from API **error codes** via i18n — never from raw English
  strings.
- **Results** lead with a stable summary. Keep warnings and unavailable
  data distinct from successful readings and zero values.

---

## 8. Interaction & motion

- The four duration tokens are 100 ms for press and outgoing headers,
  120 ms for colour and dismissal, 180 ms for selection and entry, and
  240 ms for the navigation and language panels.
- Keyboard search skips entrance animation. The first use may fetch a chunk. A moving selection uses a transform
  on a measured background or underline. Update its dimensions immediately.
- The previous visible header fades inside an inert layer. Navigation,
  inputs and new results stay interactive. A superseding route clears it.
- Data, skeletons and tables are static. Delay the inline busy animation
  180 ms. Copy feedback pairs a temporary check with a localized toast.
- Only local Ping options and credentials interpolate their grid height.
  Avoid animating table height, sorting or initial page layout.
- Reduced motion removes spatial transitions, route clones and looping
  animation. Colour and opacity feedback may still last up to 60 ms.
- Native controls use Material feedback and platform duration settings.
  Updating a network reading leaves the row in place.

---

## 9. Accessibility

- Use semantic, accessible primitives (Radix) — they ship correct roles, focus
  management, and keyboard support. Keep `Label`↔control associations.
- Every interactive element shows a visible focus ring (`focus-visible:ring`).
  Do not remove it.
- Icon-only controls require an `aria-label`; decorative icons are `aria-hidden`.
- Maintain contrast: body text on `background`, secondary text on
  `muted-foreground`. Verify both themes when introducing a surface.
- Name each dialog, sheet and select. Dismissal returns keyboard focus to the
  launcher or to the field that received the shortcut. Selecting a destination
  lets the destination page handle focus.

---

## 10. Iconography

- **Lucide React**, monochrome, typically `size-4`–`size-5`. One icon set, one
  visual weight.
- Icons clarify, they don't decorate. Pair an icon with a label where meaning
  isn't obvious.
- The brand mark (`components/shell/brand-mark.tsx`) is a solid inverted tile
  (black-on-white / white-on-black) — a logo, not an accent.

---

## 11. Responsiveness

- Mobile-first. Layouts reflow from multi-column grids to single column; the
  sidebar becomes a sheet.
- Wide data (tables) gets a dedicated mobile presentation (stacked cards) rather
  than horizontal scroll where practical.
- Tap targets stay comfortable; primary actions go full-width on small screens.
- **Smartwatches (≤ 320 px):** the shell drops the page icon, stacks
  detail rows, wraps long addresses, and reduces card/search padding. Round
  Wear OS displays get a 14 vw inline safe area (Apple Watch stays rectangular);
  the fallback is published as `data-display-shape` by
  `components/display-profile.tsx`.
- **Foldables:** `horizontal-viewport-segments: 2` puts navigation in the first
  segment and the page in the second, so nothing is split by the hinge.
  `vertical-viewport-segments: 2` gives the top segment to the top bar and page
  header. Inside one segment the content is narrower than the viewport, so
  wide blocks stack. ASN uses the available container width. Keep dialogs
  inside one physical segment, including when the navigation moves to the
  right for RTL.

---

## 12. Internationalisation

- The UI is translated (26 locales, see `lib/locale-config.ts`) and must never assume English string length.
  Allow labels to wrap/truncate gracefully.
- UI strings live in `lib/i18n.ts` and `lib/tool-i18n.ts`; never hardcode
  user-facing copy in components. API responses return codes, the UI translates.

---

## 13. Do / Don't

**Do**
- Build from tokens and `components/ui/` primitives.
- Reserve colour for status and location.
- Verify both light and dark themes for every change.
- Lead views with a clear summary and design all four states.

**Don't**
- Hardcode hex or raw Tailwind palette colours for status (breaks a theme).
- Reintroduce a brand accent colour into chrome (buttons, nav, icons, mark).
- Hand-roll controls that a shadcn/Radix primitive already provides.
- Use `next/font/google`, heavy shadows, decorative gradients, or noisy motion.

---

## 14. Extending the system

When adding a tool or surface:

1. Reuse `ToolPageShell` and register navigation in
   `components/shell/nav-config.ts`.
2. Compose from `components/ui/` primitives and the shared panels; style only
   with semantic tokens via `cn()`.
3. Design loading, empty, error, and result states.
4. Add a new shadcn primitive only if one is genuinely missing — match the
   existing token usage and `data-slot` conventions, and confirm it works in
   both themes.
5. Run `pnpm lint && pnpm typecheck && pnpm build` and review the change in both
   themes before committing.
