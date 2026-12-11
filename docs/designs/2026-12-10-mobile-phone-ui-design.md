---
lang: en
date: 2026-12-10
status: approved
owner: platform-lead (design review and ADR ruling), ux-designer-agent (design), design-system-agent (token and doctrine ruling), frontend-engineer (implementation), pm (dispatch)
related: docs/designs/2026-10-08-wave-u-ux-overhaul-design.md, docs/designs/2026-10-11-ui-label-and-mobile-table-sweep-design.md, docs/designs/2026-10-09-ui-critique-fixes-design.md, docs/designs/2026-11-01-quality-gate-web-types-and-e2e-design.md, docs/design-system/design-guide.md, docs/design-system/design-tokens.md, docs/design-system/design-accessibility.md, ADR-0082, ADR-0083, ADR-0087, workspace ADR-0065 (accessibility), workspace ADR-0070 (Preview Verification)
spec: 2026-12-10-mobile-phone-ui-design
---

# Design - Phone UI Fixes (360 to 430 px portrait, 844x390 landscape)

> **Status**: Approved by DEC-20261210-01 on 2026-12-10. PR-1 to PR-5 merged (PR 1099 through PR 1103). PR-6 is authorised by DEC-20261211-03. Open rulings in section 12 remain except item 2(b).

## 1. Problem and evidence

### 1.1 Problem statement

The owner reports that PC and iPad are fine but the phone UI is "not properly implemented". The earlier mobile work (Wave U, the 390 px table sweep, the OVERFLOW-390 hardening) checked a desktop browser window narrowed to 390 px. A narrowed window ignores the meta viewport, touch input and the pointer media features, so it could not see the defects below. A runtime audit with phone emulation (`isMobile`, `hasTouch`, `deviceScaleFactor` 3, iPhone user agent, system Chrome) found no horizontal overflow, but found that the phone experience is held back by one blocker (the open drawer is unreadable in the light theme) and by a set of density, sizing and stacking defects that all trace back to desktop assumptions in `app/web-next/app/styles.css`.

Persona and job (JTBD): the deal analyst or IC reviewer on a phone, triaging the decision inbox, reading a stage summary and recording a short decision between meetings. Input is a touch screen at 360 to 430 px wide, in light or dark theme. Output is a stage screen that can be read and operated with one thumb without zooming, without hunting for hidden navigation, and without controls that are hard to hit. No screen, API or data contract changes. This is a display-layer fix of the app shell and shared CSS classes.

### 1.2 Audit method

- Private production build on a temporary seeded database and a free port (never 7748 or 7749), per `docs/designs/2026-10-09-ui-critique-fixes-design.md`. The build reflected the working tree at audit time.
- 100 routes per run: 82 application routes (static and dynamic, demo project and opportunity), 15 admin pages and 3 public pages. Runs at 360x740, 390x844 (light and dark), 430x932 and 844x390.
- Extra probes: open drawer, modals, popovers, sticky stack, `.bms-canvas`, flow graph. Screenshots were saved outside the repository and are not durable; the implementation PRs re-capture evidence under `docs/evidence/` (section 9).
- Clean results: across about 500 route-viewport loads there was no horizontal overflow (`documentElement.scrollWidth` never exceeded the viewport), no clipped element, no unscrolled table and no text under 12 px. Measured counts below are for the 390x844 light run unless stated.

### 1.3 Runtime findings (IDs from the audit, kept)

| ID | Where | Symptom | Severity | Suspected selector and file:line |
|---|---|---|---|---|
| M-01 | Open drawer, every route, 880 px and below, light theme | Nav text rgb(93,101,114) on a measured background of about (105,108,114): roughly 1.1:1. `--sidebar-bg` is alpha 0.02 over the 0.55 black scrim and the blurred page. Dark theme is legible. | blocker | `.app-sidebar` `background: var(--sidebar-bg)` `styles.css:71`, `:203`, `:1548`; drawer rules `:1861-1887`; scrim `.modal-backdrop` `:3088` |
| M-02 | All pages with a `<main>` | Content column 248 px at 360, 278 at 390 (310 on project overview) because `main` keeps 2.5rem side padding inside the 1rem `.app-content` padding | major | `main { padding: 1.5rem 2.5rem }` `styles.css:249-256`; `.app-content { padding: 1rem }` `:1891-1893` |
| M-03 | Stage routes | The sticky topbar wraps its actions onto 2 to 3 rows: 159 px (21 percent of the viewport) at 360x740, 111 px (13 percent) at 390x844 stage pages, 63 px on `/deals`, 63 px (16 percent) at 844x390 | major | `.topbar` `styles.css:2958-2970`; `.topbar-actions { flex-wrap: wrap }` `:4215`; `components/AppShell.tsx:196-260` |
| M-04 | Every stage route | The sticky compact stage stepper (`top: 3.2rem`, 47 px tall, z-index 5) is fully covered by the topbar (63 to 159 px tall, z-index 40) once stuck | major | `.stage-stepper-wrap` `styles.css:4050` |
| M-05 | About 60 routes | 240 to 245 form controls per sweep compute to 13 or 14 px, so iOS Safari zooms on focus | major | `.sizing-new-input` `styles.css:3591`, `-sm` `:3613`; `.form-input` fields (for example `components/wacc/BetaPanel.tsx:312,320`) |
| M-06 | Everywhere | About 1,300 to 1,550 interactive elements per sweep under 44x44 px: `.btn-ghost.btn-sm` 29 to 33 px, `.control-chip` 30, `.handoff-cta` 26, `.library-tab` 37, `.btn-primary` 42, summaries 19 to 35, `.cell-reason-toggle` 18 high, drawer links 36 to 42, native checkboxes 13x13 | major | `.handoff-cta` `:3792`; `.control-chip` `:3970`; `.library-tab` `:1906`; `.side-nav-link` `:1636`; `.handoff-panel > summary` `:4106` |
| M-07 | `/wiki`, `/projects/:id/dd` | Inline links 14 to 16 px high; the wiki diagram image scales to about 278 px and its text is illegible | minor | inline `a` in wiki content; `.guide-link` `:4356` |
| M-08 | `/projects/:id/wacc`, `/partnership`, `/deals/:id/s7`, `/comp-parity` | Tables scroll inside `.table-scroll` (not clipped) but the scroller is only 236 to 278 px wide; the WACC table is 2,386 px, the S7 table 1,280 px | major | `.table-scroll` `:3526`; `.table-fixed-pct` min widths; main padding (M-02) |
| M-09 | `/opportunities/:id?tab=sketch` | `.bms-canvas` is `min-width: 720px` with no overflow wrapper; a synthetic injection raised the document width from 390 to 776 px. The seed has no sketch, so the real data path did not render. | major | `.bms-canvas` `:3869-3874`; `components/SketchCanvas.tsx:120` |
| M-10 | Any page with `GlossaryTerm` or `SourceTooltip` near the right edge | Popovers are `left: 0`, 260 or 280 px wide with no edge clamp. With the trigger forced to x=230 the popover spans 213 to 493 px in a 390 px viewport. Reproduced with a forced position only; no right-side trigger exists in the seed. | major | `.glossary-popover` `:589`; `.source-popover` `:620`; `components/GlossaryTerm.tsx`, `components/SourceTooltip.tsx` |
| M-11 | `/agents` (40 of 45 description cells), `/admin/adr` (24 file names) | Ellipsis hides meaning; cells have no `title` and no interactive wrapper, so a phone user cannot read the full text | minor | `.cell-truncate` `:2741` |
| M-12 | Open drawer | The page behind the open drawer still scrolls (no scroll lock); in landscape the drawer content (802 px) scrolls inside a 390 px panel. Modals were not measured. | minor | drawer rules `:1861-1887`; `components/AppShell.tsx:402-420` |
| M-13 | Stage routes | Stage tabs wrap into up to three rows with right-aligned orphans | minor | `.stage-tabs` `:4115`, `.stage-tab` `:4116` |
| M-14 | `/flows` | The node cards looked cut off at the right edge in a screenshot. **Re-checked while writing this design**: the graph is a 1,184 px wide SVG inside a deliberate `overflow-x: auto` container (client width 278 px, scroll width 1,184 px), with an edge fade; this is not clipping. Residual: the scroll hint is a `title` attribute only (hover-only), and the scroller is not a labelled keyboard-focusable region. | minor, reclassified | `app/flows/flow-graph.tsx:246-247` |

### 1.4 Static findings (design-system-agent, read only; F-IDs are assigned here, F3 is the RowMenu item named in the Row 0 brief)

| ID | Finding |
|---|---|
| F1 | `100vh` appears at `styles.css:1541`, `:1554`, `:2281`, `:2834`, plus `h-screen` at `components/AppShell.tsx:564` and inline 85vh, 90vh and 60vh caps in dialogs (`CommitteeMinutesView.tsx:379`, `stages/CapexTrancheTable.tsx:243`, `BrownfieldScopePanel.tsx:134`, `GreenfieldScopePanel.tsx:276`, `BaselineConfirmDialog.tsx:43`, `DdStage.tsx:1762/1850/1931`, `CapabilityJudgementDialog.tsx:124`, `brownfield/DiscoveryPanels.tsx:96`). The mobile drawer rule keeps the base `height: 100vh` (`:1554`) because `:1861-1887` sets `top` and `bottom` but never resets `height`. |
| F2 | Sticky offsets are hard-coded and ignore the real topbar height: `2.7rem` (`:3016`, `:4519`), `3.2rem` (`:3657`, `:4050`), `5.2rem` (`:2279`, `:3227`, `:3283`). |
| F3 | `components/crud.tsx:224-229` closes the row menu on any `window` resize and on any capture-phase scroll, and uses `mousedown` for the outside tap. |
| F4 | `tests/unit/layout-fixed.test.ts` allowlists every `position: fixed` selector. No new fixed selector may be added. |
| F5 | 50 `:hover` rules are unguarded. Four carry motion: `.card:hover` `:1447`, `.process-card:hover` `:3252`, `.market-industry-btn:hover` `:3396`, `.handoff-cta:hover` `:3804`. Tailwind v4 already wraps its `hover:` utilities in `(hover: hover)`. |
| F6 | The doctrine (`docs/design-system/`) never mentions touch targets, safe areas, `dvh` or form font size. `--touch-target` exists at `styles.css:147` but is missing from `design-tokens.json` and `design-tokens.md`. |
| F7 | The workspace lint rejects raw px values other than 0 and 1 on lines without a `design-token-exempt` marker, so new rules must use tokens (`var(--touch-target)`), not `44px`. |
| F8 | Precedent for `dvh` with a `vh` fallback: `app/settings/connected-apps/page.tsx:173` (`min(85dvh, 48rem)`), pinned by `tests/unit/connected-apps-page.test.ts:188`. |

### 1.5 Pre-existing partial fixes this design generalizes

Phone sizing was applied screen by screen, which is why it looks uneven: the inbox (`styles.css:4161-4166`), `.our-company-stage` (`:4467-4470`), `.row-menu-item` (`:4467`), `.topbar-logout` and `.topbar-icon-btn` (`:4176`), `.back-link` and `.theme-toggle-compact` (`:4180-4181`) already use `var(--touch-target)`. This design moves that rule to the shared classes instead of adding more per-screen rules.

## 2. Scope, priority and PR slices

The Sequential Branch Dependency Rule applies: one PR at a time, each merged before the next is opened. Six PRs, in priority order. Each PR carries its own slice of token and doctrine change (section 6), written in the order `design-tokens.json`, then `design-tokens.md` and the doctrine page, then `styles.css`.

| PR | Contents | New tokens | TSX changes |
|---|---|---|---|
| PR-1 Drawer and gutter | M-01 opaque drawer, drawer `height: auto` (F1, drawer part), M-02 and M-08 gutter; phone-emulation test harness and first assertions | none | none |
| PR-2 Topbar and sticky | M-03 single-row topbar with utilities in the drawer, M-04 sticky offsets, `--topbar-h`, M-13 watch check | `--topbar-h` | `AppShell.tsx` |
| PR-3 Form size and touch targets | M-05 16 px controls, M-06 44 px targets, M-07 partial (links), registration of `--touch-target` | `--fs-input`, `--touch-target` (registered) | a few checkbox label wrappers |
| PR-4 Contained content | M-09 canvas scroll region, M-11 wrapped truncation, M-14 residual scroll hint, `(hover: hover)` guards (F5) | none | `SketchCanvas.tsx`, `flow-graph.tsx` |
| PR-5 Behaviour | M-10 popover clamp, M-12 scroll lock (if the owner agrees), F3 row menu | none | `GlossaryTerm.tsx`, `SourceTooltip.tsx`, `crud.tsx`, small hook in `lib/` |
| PR-6 Dynamic viewport | `dvh` with `vh` fallback (F1 remainder), dialog caps moved into `.modal-panel` | none | `AppShell.tsx:564` and the dialog components in F1 |

Out of scope for this design: M-07 diagram image legibility (needs the wiki content pipeline), the 2,386 px WACC table as a screen redesign (section 11), viewport-fit and safe-area (decision 5.a), any desktop or iPad-landscape change.

Dependency notes. PR-1 first because M-01 is a blocker with a CSS-only fix. PR-2 needs the platform-lead ruling in section 12 before it starts, because it adds a token and changes the "Sidebar drawer" component row. PR-3 follows PR-2 so the new 44 px topbar controls and the 16 px inputs land on a stable topbar. PR-4 and PR-5 are independent of PR-2 and PR-3 and may be reordered by the owner.

## 3. Common rules for every item

- One primary action per screen is unchanged. No new screen, no CRUD surface and no stage-linkage change. The JTBD stays as stated in 1.1.
- Breakpoints reused: 880 and 640 plus `(pointer: coarse)` and `(hover: hover)`. No new breakpoint. Phone-only changes use the 640 band so iPad portrait (744 to 834) keeps the layout the owner reports as fine; drawer-related changes use 880 because the drawer itself exists at 880 and below (iPad portrait has the same M-01 blocker and receives the same fix).
- No raw px except 0 and 1 outside exempt lines (F7). Dimensions come from tokens.
- No `maximum-scale` and no `user-scalable=no` anywhere (WCAG 1.4.4). The default Next.js viewport meta (`width=device-width, initial-scale=1`) stays as is.

## 4. Item designs

### 4.1 M-01 Opaque drawer (PR-1, blocker)

- Decision: inside the existing `@media (max-width: 880px)` block, the open and closed drawer rules (`styles.css:1861-1887`) set `background: var(--surface)` and `backdrop-filter: none`. The desktop sidebar keeps `--sidebar-bg` (a quiet tint on the page background). The drawer sits on a dark scrim, so it needs a solid layer; `--surface` is the existing elevated-layer token and its pair with `--muted-fg` is already used on cards.
- Also in that rule: `height: auto`, so `top: 0; bottom: 0` define the height. This removes the base `height: 100vh` from the drawer (F1, drawer part). It is correct by construction on iOS, where `bottom: 0` follows the visible area and `100vh` does not; it cannot be verified in this environment (section 13).
- Tokens and selectors: `.app-sidebar` under `.app-shell[data-sidebar-state="open"|"closed"]`; `--surface`.
- Acceptance: computed `background-color` of the open drawer has alpha 1 in light and dark at every phone viewport; contrast of `.side-nav-link` (inactive), `.side-nav-link-active`, `.sidebar-group-label` and `.sidebar-footer` text against the drawer background is at least 4.5:1 in both themes; the existing focus trap, ESC and backdrop close still work; `layout-fixed.test.ts` allowlist unchanged.

### 4.2 M-02 and M-08 Content gutter (PR-1)

- Decision: in the existing `@media (max-width: 640px)` block, `.app-content main { padding-inline: 0 }` (vertical padding stays). The 1rem `.app-content` padding becomes the only gutter, so content is 328 px at 360, 358 at 390, 398 at 430 (up from 248, 278, 318). The override sits in `@layer components`, which beats the `@layer base` `main` rule.
- The 640 band is chosen over the 880 block so iPad portrait keeps its current gutter.
- M-08: tables keep their scroll behaviour; the gutter fix gives scrollers 80 px more width. Card-stacking the 2,386 px WACC table is a screen redesign and is not part of this fix (section 11).
- Acceptance: at 360, 390 and 430 the first `<main>` inside `.app-content` has computed `padding-left` and `padding-right` of 0 and `getBoundingClientRect().width` at least `viewport - 32`; 641 and wider unchanged (computed padding still 2.5rem); no new horizontal overflow (the existing OVERFLOW-390 check, now under phone emulation).

### 4.3 M-03 and M-04 Topbar and sticky stack (PR-2)

- Token: `--topbar-h`, default `3.2rem` (matches today's desktop topbar), overridden to `3.9rem` in the existing 880 block (44 px control plus the 0.55rem vertical padding, matching the measured 63 px). `.topbar` gets `min-height: var(--topbar-h)`; at 880 and below `.topbar-actions` is `flex-wrap: nowrap` (overriding `:4215`).
- Phone topbar (640 and below), recommended option (decision 5.b): one row containing the menu toggle, the back link (flexible, label truncated with ellipsis, full label stays in its accessible name) and the notification bell (non-admin). Language, theme, change password, log out and the user id move into a utility group in the drawer footer, above the existing `.sidebar-footer` disclaimer. The group reuses the existing `LocaleSwitcher`, `ThemeToggle` and the existing buttons; it is rendered only while the phone query matches (a `(max-width: 640px)` `matchMedia` beside the existing 880 one in `AppShell`), never duplicated and hidden with CSS, so no duplicate ids or double tab stops. Both sidebar variants (business and admin) receive it.
- Sticky offsets (F2): every sticky `top` that tucks under the topbar uses the token: `.stage-stepper-wrap` and `.sizing-step-rail` become `top: var(--topbar-h)`; `.process-header` and `.dry-run-summary-bar` (`2.7rem`, which already overlapped the topbar by about 8 px on desktop) become `top: var(--topbar-h)`; `5.2rem` offsets become `calc(var(--topbar-h) + var(--space-8))`. Desktop keeps its pixels except the two `2.7rem` bars, which move down 8 px to clear the topbar; the visual snapshots under `tests/e2e-visual/__screenshots__` may need a re-baseline.
- Compact stepper: at 880 and below the compact stage stepper is `position: static`. It is a collapsed disclosure that was never visible while stuck (M-04), and removing the stick saves 47 px of permanent chrome on phones. `html { scroll-padding-top: var(--topbar-h) }` keeps focused elements from sitting under the topbar (WCAG 2.2 SC 2.4.11 intent).
- M-13 watch item: after PR-3 raises tab targets to 44 px the wrapped tab area could exceed 15 percent of the viewport. PR-3 measures it; if it does, a follow-up designs a scrolling tab strip (the `.stage-tab-menu` is absolutely positioned and would be clipped by a naive `overflow-x`, so it is not done speculatively here).
- Acceptance: at 360x740, 390x844, 430x932 and 844x390 the topbar has the height `--topbar-h` on every route (single row, `getBoundingClientRect().height` within 1 px of the token) and `documentElement.scrollWidth` is unchanged; at 880 and below no sticky element other than the topbar has a top edge above the topbar's bottom edge; `elementFromPoint` at the centre of any sticky element returns that element or a descendant; sticky chrome is at most 20 percent of the viewport height in portrait and 25 percent in landscape; every drawer utility is reachable by keyboard and by tap, and log out still works.

### 4.4 M-05 16 px form controls (PR-3)

- Token: `--fs-input: 1rem`. Under `@media (pointer: coarse)`, `input`, `select` and `textarea` (excluding checkbox, radio, range, file, color, submit and button types) use `font-size: var(--fs-input)`. The block is unlayered and placed after `.sizing-new-input-sm` (`styles.css:3613`) and the `.form-input` rule, because those class rules are unlayered and the element selectors in `@layer base` would lose to them.
- Why `(pointer: coarse)` and not a width query: iOS zooms on focus by device input type, not by window width; a narrowed desktop window must keep the dense 13 px controls. Phone emulation reports `pointer: coarse` and `hover: none` (checked).
- Placeholders keep `--fs-caption` (`:309-313`) to avoid a visual jump; only the typed value size changes.
- Acceptance: under phone emulation every visible text input, select and textarea has computed font size at least 16 px across the route list; under a desktop context the same controls keep 13 or 14 px (no desktop density change); no control overflows (OVERFLOW check).

### 4.5 M-06 44 px touch targets (PR-3)

- Token: register `--touch-target: 44px` (already defined at `styles.css:147`) in `design-tokens.json` and `design-tokens.md`.
- Decision: one unlayered block under `@media (pointer: coarse) and (max-width: 880px)` sets `min-height: var(--touch-target)` (and `min-width` for icon-only controls) on the shared classes: `.btn-primary`, `.btn-ghost`, `.btn-danger` (including `.btn-sm`), `.control-chip`, `.handoff-cta`, `.library-tab`, `.tab`, `.tab-nav button`, `.stage-tab`, `.side-nav-link`, `.handoff-panel > summary`, `.cell-reason-toggle`, `.guide-link` when it stands alone on a line, and the form controls of 4.4. The per-screen 44 px rules from 1.5 stay (they become redundant and may be removed in the same PR).
- Native checkboxes and radios: the visible label row becomes the 44 px target (`min-height: var(--touch-target)`, `display: inline-flex`, `align-items: center`); a bare checkbox in a table cell (S7 longlist, `/brownfield`) is wrapped in a label by frontend-engineer. The count of such sites is expected to be small and is enumerated in the PR description.
- Exemptions: inline links inside running text (WCAG 2.2 SC 2.5.8 inline exception), the `.skip-link` (hidden until focus), and anything not visible.
- Scope of the media query is decision 5.e. The compound query leaves iPad landscape (wider than 880) untouched.
- Acceptance: under phone emulation, for every route in the list, every visible `a[href]`, `button`, `summary`, `[role=tab]`, `input`, `select` and `textarea` outside the exemptions has height at least 44 px (tolerance 0.5 px), icon-only controls also width at least 44 px; the count of violations per route is reported and must be zero.

### 4.5.1 Follow-up: remaining phone touch targets

The PR-3 target acceptance remains open. On current main `a7d20fd7`, a fresh isolated, seeded 76-route sweep at 390 x 844 with touch mobile emulation found 141 visible targets shorter than 43.5 CSS px by the original measurement heuristic, plus the 36 px sidebar brand when the drawer is open. The 141 is a sum of route appearances, not a count of distinct controls: it includes 62 wiki links and 32 appearances of one project navigation class. The sweep reports 134 anchors and seven buttons. The original inline-link exemption heuristic uses parent text and is not a WCAG conformance determination. Investigate each affected component and report true in-flow text links separately; do not claim every measured item violates WCAG.

- Preserve the PR-3 coarse-pointer and 880 px boundary and use `--touch-target`; leave desktop and 1024 px touch layouts unchanged. Do not change `.btn-sm` font size or padding under ADR-0083.
- Address discrete navigation links, including the drawer brand and project navigation, and action buttons with explicit component-specific classes or wrappers. Size the interactive box itself, not only its parent. Preserve accessible names, keyboard focus, semantics, and navigation.
- Inspect wiki links by rendered context. Links that form independent navigation rows may use a block or flex hit area; links embedded in prose keep their inline layout. Do not apply global `a` selectors or classify exemptions by CSS alone.
- Treat the source-figure action and remaining small text buttons individually. Do not enlarge an inline action in a way that overlaps text or adjacent controls; document any element deferred for a reasoned design decision.
- Acceptance: repeat the same seeded route sweep at 360 x 740, 390 x 844, 430 x 932 and 844 x 390; record route appearances and distinct component sites separately. Manually classify apparent exceptions. Require each modified discrete control to reach 43.5 px height, and icon-only controls both dimensions, and verify no horizontal overflow. On 1280 px fine pointer and 1024 px touch, verify no new sizing. Exercise taps and keyboard focus for representative wiki, project, drawer and button targets, and preserve the PR-3 input-font behavior. Capture before/after evidence and record real iOS Safari as unverified unless checked on-device.

### 4.5.2 Follow-up: discrete project navigation and inline actions

On PR-1105's seeded 390 x 844 sweep, the original size heuristic reported 69 short-target route appearances, not 69 unique controls or 69 accessibility violations. The recorded output identifies four appearances of risk-heatmap source-status links, two financial-analysis links, and one WACC source-figure button. Source review confirms the first six are discrete navigation actions, whereas the WACC button is embedded in a financial figure and opens a tooltip. Unclassed anchors and the other inline buttons require their own rendered-context review; the old aggregate alone cannot determine whether the WCAG 2.2 inline exception or spacing alternative applies.

- Give the risk source-status links and the two financial-analysis navigation links component-specific 44 px high interactive boxes at coarse pointer and 880 px or less, using `--touch-target`. Preserve link text, destinations, keyboard focus and the status/hint content. Allow labels to wrap without horizontal overflow; do not enlarge all anchors or change `.btn-sm` typography or padding. Fine-pointer desktop and 1024 px touch retain existing sizing.
- Inspect the source-figure button and the remaining inline buttons individually before changing them. An inline text exception cannot automatically be assumed for an action button. Avoid a 44 px overlay that covers nearby text or intercepts neighboring controls. If a safe change requires restructuring, leave it as a separately documented follow-up rather than asserting this acceptance is closed.
- Acceptance: use seeded mobile-emulated routes at 360 x 740, 390 x 844, 430 x 932 and 844 x 390. Verify the actual hit boxes for the changed links are at least 43.5 px high, non-overlapping and tappable, keyboard focus/destinations remain correct, no horizontal overflow is introduced, and desktop 1280 px and touch 1024 px sizing remains unchanged. Repeat the existing route sweep, record route appearances and distinct control sites separately, and identify unclassified targets and seeded data coverage explicitly. Capture before/after evidence. Real iOS Safari remains unverified unless checked on device.

### 4.5.3 Follow-up: source figures in WACC tables

The 63 short appearances at 390 px after PR 1106 are a seeded, route-level size count, not a count of unique violations. One appearance is the WACC source figure. `SourceTooltip` also appears in the data explorer and procedure viewer, so a global change would affect contexts not covered by the WACC evidence. The WACC confirmed value and saved components place the figure in table cells, with neighboring cells containing other information or links. A transparent 44 px overlay could intercept those neighbors.

- Provide an explicit opt-in for the two WACC table uses of `SourceTooltip`. Under coarse pointer and at most 880 px, make the actual button at least `var(--touch-target)` in each dimension. Let the table row grow in normal flow. Keep the numeric text, provenance, existing focus and tooltip behavior. Do not use an expanding positioned overlay, change all source figures, or alter fine-pointer and 1024 px touch sizing. Preserve the no-provenance bare-value behavior.
- Verify seeded confirmed and saved WACC values with provenance. Include multiple adjacent rows, an adjacent actionable link, long values and missing provenance. At 360 x 740, 390 x 844, 430 x 932 and 844 x 390, check actual button dimensions, disjoint hit rectangles, center-point taps, tooltip bounds and outside dismissal, keyboard focus and Escape, and no new page-level overflow. Verify desktop 1280 px and touch 1024 px retain sizing. Test both themes and disclose actual iOS Safari as unverified unless tested on device. Compare before/after route appearances and distinguish inline links, small action buttons and unexamined items; do not treat the residual aggregate as WCAG conformance.
- This is a bounded WACC improvement. Data explorer, procedure viewer and other inline actions remain subject to separately rendered-context review; do not classify them as exempt without evidence. If table-cell growth breaks clipping, readability or neighboring actions, stop and redesign that instance rather than intercepting another target.

### 4.5.4 Follow-up: company table navigation

The candidate name in the brownfield longlist, the financial details link in the company table, and breadcrumb navigation links are discrete navigation controls. On a coarse pointer at widths up to 880px, their clickable anchors use the 44px touch target token and wrap long table text. Desktop and larger tablet layouts retain their existing sizes. Inline links embedded in prose remain unchanged. Verify these links using mobile touch, keyboard focus, long names, and layout overflow checks. The outstanding small-target count is a count of route exposures, not a count of WCAG violations; classify the remaining contexts individually. Real iOS Safari requires device verification.

### 4.6 M-09 Canvas scroll region (PR-4)

- Decision: wrap `.bms-canvas` in the existing `.table-scroll` pattern (`role="region"`, `tabIndex={0}`, an `aria-label` from the locale catalog) at `components/SketchCanvas.tsx:120`. No new CSS, no reflow of the nine business-model blocks (their spatial layout carries meaning). `.table-scroll` already provides `overflow-x: auto; max-width: 100%`.
- Acceptance: with a sketch v2 fixture, at 390 `documentElement.scrollWidth` equals the viewport, the canvas is 720 px inside a scroll region whose `scrollWidth` exceeds its `clientWidth`, and the region is reachable by Tab and has an accessible name. Fixture: the demo seed has no sketch; the PR adds one to the test seed or injects a v2 sketch through the existing sketch API.

### 4.7 M-10 Popover clamp (PR-5)

- Decision: both popovers keep `position: absolute` (no new fixed selector, F4). Add `max-width: calc(100vw - var(--space-4) * 2)` to `.glossary-popover` and `.source-popover` so they never exceed the screen, and a small shared hook in `lib/` measures the popover after it opens and shifts it left by the overflow with an inline `left` (the `RowMenu` already positions itself from a measured rect in a layout effect, so this is the same technique). The popover stays tap-toggled (`onClick` already pins it) and dismisses on `Escape` and on an outside `pointerdown`.
- Acceptance: with the trigger forced to the right edge at 360 and 390 the popover rect lies within 8 px of both viewport edges; with the trigger at the left the popover position is unchanged; Escape and outside tap dismiss it.

### 4.8 M-11 and M-14 Truncation and scroll hint (PR-4)

- M-11 decision: at `(max-width: 640px)` `.cell-truncate` wraps (`white-space: normal; overflow-wrap: anywhere; text-overflow: clip`). A `title` is invisible on touch, and the descriptions and file names are the content, not decoration. `.glossary-preview` keeps its two-line clamp because each card is a link to the full text.
- M-14 decision: not a clipping bug (section 1.3). Residual fix only: the flow graph scroller gets `role="region"`, `tabIndex={0}` and an `aria-label` (the `.table-scroll` pattern), and the scroll hint that is now a `title` attribute is shown as visible text under `(hover: none)` or `(max-width: 640px)`. Whether this is in scope is decision 5.d.
- Acceptance: on `/agents` at 390 no `.cell-truncate` cell has `scrollWidth` greater than `clientWidth`; on `/flows` the graph region is focusable, named, and its hint text is visible without hover.

### 4.9 M-12 Scroll lock (PR-5, decision 5.c)

- Recommended decision: CSS only. `html:has(.app-shell[data-sidebar-state="open"])` and `html:has(.modal-backdrop:not(.drawer-backdrop))` set `overflow: hidden`, and `.app-sidebar` and `.modal-panel` set `overscroll-behavior: contain`. `data-sidebar-state="open"` exists only in the mobile drawer; the drawer backdrop is always mounted, so it is excluded. The `:has()` form has precedent at `styles.css:4517`.
- Acceptance: with the drawer or a modal open, user scroll input does not move the background; closing restores user scrolling at the same position; the drawer panel still scrolls internally in landscape. CSS `overflow: hidden` does not prevent JavaScript from changing the scroll position: Chromium phone emulation confirmed that `window.scrollBy` can move the page while the lock is active. The former scripted-scroll criterion is therefore not achievable with the approved CSS-only approach. Real iOS touch and rubber-band behavior remain a device check (section 13).

### 4.10 F3 Row menu (PR-5)

- Decision: in `components/crud.tsx:219-232`: outside tap uses `pointerdown` (the `LocaleSwitcher` precedent) instead of `mousedown`, because iOS Safari does not dispatch mouse events for taps on non-clickable elements; `resize` closes the menu only when `window.innerWidth` changed (an address-bar collapse changes the height only); `scroll` closes the menu only when the event target is not inside the menu, so a long menu can scroll.
- Acceptance: unit test of the handler logic with simulated events (height-only resize keeps it open, width resize closes, scroll inside the menu keeps it open, document scroll closes, pointerdown outside closes); a scenario test on a page that renders a `RowMenu` once a fixture row exists (the demo seed has none). A source test pins `pointerdown` and the width comparison.

### 4.11 F5 Hover guards (PR-4)

- Decision: wrap the four motion-bearing rules (`.card:hover`, `.process-card:hover`, `.market-industry-btn:hover`, `.handoff-cta:hover`) in `@media (hover: hover)`. The other 46 colour-only hover rules are left as they are; a sticky colour change after a tap is cosmetic and guarding all of them would be a large diff for no measured defect.
- Acceptance: source test asserts those four selectors occur only inside a `(hover: hover)` block; under phone emulation a tap on a card leaves its computed `transform` as `none`.

### 4.12 F1 Dynamic viewport units (PR-6)

- Decision: every `100vh` in `styles.css` is paired with a `100dvh` declaration after it (`min-height: 100vh; min-height: 100dvh;`) at `:1541`, `:1554` (desktop sticky sidebar; the mobile drawer already uses `height: auto` from 4.1), `:2281` and `:2834`. `AppShell.tsx:564` `h-screen` becomes `h-dvh`.
- Dialogs: because an inline style object cannot carry a fallback, the dialog panels in F1 drop their inline `maxHeight` and inherit `.modal-panel`, whose cap (`styles.css:3096`, `82vh`) is rewritten as a `vh` and `dvh` pair. Inner scrolling lists with their own cap (the 60vh ones) follow the connected-apps precedent (`min(60dvh, <rem>)` inline, F8) and are pinned by a source test; this extends the precedent and is approved by the design-system-agent ruling in DEC-20261211-03.
- Acceptance: source test fails on any `100vh` without a `100dvh` companion in the same rule and on inline `vh` caps in the listed components; computed layout is unchanged on desktop (`dvh` equals `vh` there).

## 5. Decisions for the owner

| | Decision | Recommendation | Trade-off |
|---|---|---|---|
| a | `viewport-fit=cover` plus safe-area tokens: adopt now or defer | **Defer.** Keep the default viewport (no `viewport` export needed). | The audit found Safari already insets the page in landscape without `cover`, so there is no overlap defect. Adopting it buys only edge-to-edge background behind the notch, and costs: an `export const viewport` with `viewportFit: "cover"`, four safe-area tokens in `design-tokens.json` and `design-tokens.md`, a doctrine amendment, and padding changes on at least six surfaces (topbar, drawer, toast region, modal backdrop, content, sticky bars) that cannot be verified without a real device. Deferring leaves visible side bars on notched iPhones in landscape. If the owner finds those bars unacceptable on a real iPhone, a follow-up PR adds the tokens and the viewport export together. |
| b | Phone topbar: which actions stay on one row | **Keep: menu toggle, back link, notification bell (non-admin). Move to the drawer footer: language, theme, change password, log out, user id (option C).** | Option A (a "more" overflow menu in the topbar) keeps log out one tap closer but adds a new menu component and a new icon to the icon vocabulary. Option B (keep wrapping, 111 to 159 px) needs no work but keeps M-03 and breaks the sticky offsets of M-04. Option C reuses the existing drawer surface and existing controls; the cost is that log out and theme take two taps (open drawer, tap) on a phone. All options need the design-system-agent ruling in section 12 because the "Sidebar drawer" component row changes. |
| c | Drawer and modal scroll lock | **Lock both with CSS** (4.9). | Stops the background scrolling under an open drawer or dialog and removes accidental dismissal by scrolling. Costs: `overflow: hidden` on the document can still allow a small rubber-band on older iOS (verify on device); a JS body-fixed lock was rejected because it loses the scroll position. Declining leaves M-12 as a minor annoyance. Modals were not measured in the audit; the same behaviour is expected. |
| d | Is M-14 in scope | **Yes, but only the residual** (focusable named region and a visible scroll hint, 4.8). The clipping reading is refuted. | Small and independent (PR-4). Leaving it out costs nothing functionally; the owner may drop it from PR-4. |
| e | Scope of coarse-pointer sizing | **Targets: `(pointer: coarse) and (max-width: 880px)`; font size: `(pointer: coarse)` alone.** | The compound query protects iPad landscape density, which the owner reports as fine; 16 px inputs are harmless everywhere on touch. Using `(pointer: coarse)` alone for targets would also enlarge controls on iPad landscape and large touch laptops. |

## 6. Token and doctrine changes

Order in every PR: `app/web-next/design/design-tokens.json` (declared first, per its own note), then `docs/design-system/design-tokens.md` and the doctrine pages, then `app/web-next/app/styles.css`. The `_ko` mirrors in `docs/design-system/` are updated in the same PR if a parity gate applies (docs-writer to confirm).

| Token | Value | PR | `design-tokens.json` | `design-tokens.md` and doctrine |
|---|---|---|---|---|
| `--touch-target` | `44px` (exists at `styles.css:147`) | PR-3 | register under `primitive.size.touchTarget` (new `size` group) | add to the structure-token list; design-accessibility: "touch targets" section |
| `--fs-input` | `1rem` (16 px) | PR-3 | `primitive.font.sizeInput` | add to "Font sizes and spacing": form controls on coarse pointers are 16 px; the 14 px floor of `design:lint` is not affected |
| `--topbar-h` | `3.2rem`, `3.9rem` at 880 and below | PR-2 | `primitive.size.topbarH` and `topbarHPhone` | design-guide section 5: sticky offsets must derive from it; the drawer utilities addition |

Doctrine text to add (minimal): `design-guide.md` section 5 "Responsive" gains the phone rules (opaque drawer, single-row topbar, 1rem gutter); the component table row "Sidebar drawer" gains "opaque surface, utility group on phones"; `design-accessibility.md` gains a short "Touch and small screens" section (44 px targets and the exemptions, 16 px controls, reflow, no zoom lock). No safe-area token is added (decision 5.a).

Lint and test implications: `scripts/design-lint.ts` (R1 to R6) is unaffected, no new TSX colour or button-size pattern. The raw-px lint requires every new value to be a token or a unitless/zero value (F7); the `@media` conditions need a `design-token-exempt` marker like the existing ones. A small unit test checks that each new token appears in `design-tokens.json`, `design-tokens.md` and `styles.css` (no such parity test exists today). `layout-fixed.test.ts` must keep passing unchanged (F4). Visual snapshots may need a re-baseline for the two `2.7rem` bars (4.3).

## 7. Test plan

The root cause of the audit gap was a desktop window narrowed to 390 px. All phone tests use a phone context: `isMobile: true`, `hasTouch: true`, `deviceScaleFactor: 3`, an iPhone user agent, so the meta viewport and the `pointer: coarse` and `hover: none` media features are honoured (checked: they match under this emulation). `scripts/co-newbiz/ux-layout-check.ts` and the OVERFLOW-390 test in `tests/scenarios/axe-sweep.test.ts` are switched from a plain `viewport` to this context in PR-1.

**Runtime scenario** `tests/scenarios/mobile-phone.test.ts` (built on the existing harness, skipped when no Chromium is available), at 360x740, 390x844, 430x932 and 844x390, light theme everywhere and dark at 390:

| Assertion | PR | Metric used |
|---|---|---|
| No horizontal overflow on the route list (with culprit report) | PR-1 | `scrollWidth` versus `innerWidth` (existing approach) |
| Open drawer: background alpha 1, text contrast at least 4.5:1 in both themes | PR-1 | computed colours, composited, WCAG ratio |
| `main` gutter at 360, 390, 430 | PR-1 | computed padding and width |
| Topbar single row at the token height; no sticky element above the topbar bottom; sticky centre not covered | PR-2 | rect of an explicitly sized element, `elementFromPoint` |
| Form controls at least 16 px under coarse pointer, unchanged under a desktop context | PR-3 | computed `font-size` |
| Touch targets at least 44 px under coarse pointer outside the exemption list | PR-3 | computed rect per element, violations reported per route |
| Canvas scroll region, popover clamp, row menu handler, scroll lock, hover transform | PR-4 and PR-5 | rect or computed style |
| Dialog and drawer fit at 844x390 | PR-6 | rect inside the viewport, internal scroll available |

**Layout-agnostic source tests** `tests/unit/mobile-phone-css.test.ts`, following `tests/unit/input-sizing-containment.test.ts` and `tests/unit/layout-fixed.test.ts`: metrics differ between darwin and CI (wider CJK fallback fonts on Linux change wrapping, so wrapped-row counts and text-dependent heights are never asserted at runtime). The CSS intent is pinned by reading `styles.css` rule blocks: the drawer rule has an opaque `var(--surface)` background and `height: auto`; the 640 `main` override exists; `--topbar-h` is defined and no sticky rule uses `2.7rem`, `3.2rem` or `5.2rem` literals; the coarse block lists the shared classes with `var(--touch-target)` and `var(--fs-input)`; the four motion hover rules sit only inside `(hover: hover)`; every `100vh` has a `100dvh` companion; the root layout and metadata contain no `maximumScale` or `userScalable`; the fixed-selector allowlist is unchanged. The runtime assertions that depend on font metrics are limited to explicit sizes (the topbar), computed styles and `elementFromPoint`.

**Fixtures needed** (absent from the demo seed): a sketch v2 on the demo opportunity, a glossary or source figure near the right edge, a row with a `RowMenu`.

Existing suites to keep green: `layout-fixed`, `input-sizing-containment`, `connected-apps-page`, `axe-sweep` (page contract and OVERFLOW-390), `design-lint`, `contrast:check`.

## 8. Accessibility (workspace ADR-0065)

Target level: WCAG 2.1 AA. The 44 px target size is a project usability standard above the AA baseline (SC 2.5.5 is AAA in 2.1; SC 2.5.8 in 2.2 requires 24 px with an inline-link exception, which this design adopts for exemptions).

| Area | Success criteria | How the design meets it |
|---|---|---|
| Open drawer | 1.4.3 Contrast, 1.4.11 Non-text contrast | Opaque `--surface` background, text at least 4.5:1 in both themes (4.1) |
| Zoom and reflow | 1.4.4 Resize text, 1.4.10 Reflow | No `maximum-scale` or `user-scalable=no`; content width grows by 80 px; wide tables, the business-model canvas and the flow graph are two-dimensional content that scroll inside labelled regions |
| Form controls | 1.4.4, 3.3.2 | 16 px controls on touch; labels unchanged |
| Touch and pointer | 2.5.5 (project standard), 2.5.8 (2.2) | 44 px targets under coarse pointer; exemptions limited to inline links, the hidden skip link and labelled checkboxes |
| Keyboard and focus | 2.1.1, 2.4.7, 2.4.11 (2.2) | Scroll regions get `role="region"`, `tabindex="0"` and a name; the drawer utilities and any menu keep arrow, Escape and focus-return behaviour; `scroll-padding-top: var(--topbar-h)` stops focus landing under the sticky topbar |
| Orientation | 1.3.4 | No orientation lock; landscape verified at 844x390 |
| Popovers | 1.4.13 | Dismissible with Escape and outside tap, stay inside the viewport, tap-pinned |
| Hover | 2.5.1, 1.4.13 | Motion-only hover is guarded; no information is reachable only by hover after M-11 and M-14 |
| Names and state | 4.1.2, 4.1.3 | Drawer utility buttons keep their `aria-label`; the bell count stays announced; no colour-only state |

Verification method: axe-core on every phone viewport through the existing `axe-sweep` scenario (page contract and theme sweeps), the contrast assertions above, a keyboard walk of the drawer, the drawer utilities and the scroll regions, and a VoiceOver pass on a real iPhone by the owner (section 13).

## 9. Preview Verification (workspace ADR-0070)

A UI change is not done until it was seen rendered. For each PR the frontend-engineer builds a throwaway server on a free port (never 7748 or 7749) against a temporary seeded database, per `docs/designs/2026-10-09-ui-critique-fixes-design.md`, and checks under phone emulation at 360x740, 390x844, 430x932 and 844x390 (and dark at 390): the route list, the open drawer, and the PR's own surfaces. Key interactions: (1) tap the menu toggle, confirm an opaque readable drawer, tap a link, confirm navigation and that the drawer closes; (2) PR-2: the utility group in the drawer (language, theme, log out); (3) PR-3: focus a form control and confirm 16 px; (4) PR-5: open a popover at the right edge and a row menu. Evidence is attached under `docs/evidence/mobile-phone-ui/<pr>/` (before and after screenshots for each viewport, light and dark drawer, axe output).

## 10. Design checklist answers (`docs/designs/DESIGN-CHECKLIST.md`)

1. Pattern: app shell (design-guide section 5) and shared classes; no P1 to P5 stage pattern changes and no new pattern.
2. Tokens and components consumed: `--surface`, `--bg`, `--muted-fg`, `--space-4`, `--space-8`, `--touch-target`, `--fs-caption`; new `--fs-input` and `--topbar-h`; components `.app-sidebar`, `.drawer-backdrop`, `.topbar`, `.table-scroll`, `.modal-panel`, `RowMenu`, `LocaleSwitcher`, `ThemeToggle`. New tokens are approved by this Row 0 design (checklist item 2), not added during implementation.
3. CRUD conformance: no screen is added or changed; existing registration and search surfaces are untouched.
4. Icons: none new under option C. Option A would add a "more" icon to the vocabulary.

## 11. Trade-offs, risks and non-goals

- Non-goals: redesigning tables into cards (the 2,386 px WACC table stays a scroller), a bottom tab bar, a PWA manifest, orientation lock, pull-to-refresh, wiki image legibility (M-07), viewport-fit and safe-area (5.a), any desktop or iPad-landscape change.
- Risk: a global coarse-pointer block raises many controls at once; toolbars that are tight today may wrap. Mitigation: the compound query, the per-route violation report and the Preview Verification pass.
- Risk: moving utilities into the drawer hides log out one tap deeper. Mitigation: decision 5.b lets the owner choose option A.
- Risk: `100dvh` does not shrink for the on-screen keyboard on iOS; a modal with an input may sit under the keyboard. This is the same behaviour as `100vh` today, not a regression, but it is listed in section 13.
- Risk: the two `2.7rem` sticky bars move 8 px on desktop; snapshots may need a re-baseline.
- Trade-off: CSS-only scroll lock (`:has`) is concise but depends on `:has()` support (Safari 15.4 and later), which the app already uses.

## 12. Open items

1. **platform-lead**: closed. No new ADR and no ADR-0087 addendum; see DEC-20261210-02.
2. **design-system-agent**: (b) the `dvh` inline precedent for inner dialog lists is approved by DEC-20261211-03. The rulings on (a) the unlayered coarse-pointer block versus per-class rules, (c) the drawer utility group as a change to the "Sidebar drawer" component, and (d) whether `_ko` mirrors need same-PR updates remain open.
3. **owner**: decisions 5.a to 5.e.

## 13. Not verified

Not verifiable in this environment (system Chrome emulation only; no WebKit build is installed). The owner must check these on a real iPhone after each merge:

1. Drawer height and bottom items against the Safari toolbar, with the toolbar expanded and collapsed (F1, 4.1 `height: auto` correctness).
2. Focus zoom: tap each of the `/deals` search box, the `/agents` query box and a WACC input and confirm the page does not zoom (4.4).
3. Landscape on a notched iPhone: side bars, home-indicator overlap, toast position (decision 5.a).
4. Address-bar collapse while a row menu is open: the menu stays open on a height-only resize; an outside tap closes it (4.10).
5. Sticky topbar behaviour as the toolbar collapses, and that no focused field sits under it (4.3).
6. Scroll lock with the drawer and with a modal: no background scroll, no rubber-band leak (4.9).
7. Popover at the right edge, and tap-outside dismissal (4.7).
8. Card and button hover stickiness after a tap (4.11).
9. 200 percent text size and Dynamic Type; the on-screen keyboard over a modal with an input.
10. VoiceOver on the drawer, the drawer utilities and the scroll regions.
11. Dark-theme drawer in Safari (blur removal) and Pretendard font fallback metrics on iOS.

Also not verified by the audit: ECharts legend and tooltip legibility under touch; glossary-term popovers, row menus, sketch data and a real dry-run session (absent from the seed, so M-09 and M-10 were reproduced synthetically); the sticky process header and dry-run summary bar (they did not render on the tested routes); about 25 of the roughly 30 modal components; production-scale data (longer names make M-02, M-08 and M-11 worse); Android Chrome and Firefox Mobile. No pass stamp is given.

## 14. Handoff to frontend-engineer

- Reasoning: the phone defects are density, stacking and sizing defects, not overflow. Each fix is a shared-class or shell rule with a token, so the same screens do not need per-page patches. The order puts the blocker and the biggest content gain first.
- Contracts consumed: none (no API, schema or data change). DOM and CSS contracts: `.app-shell[data-sidebar-state]`, `.app-sidebar`, `.drawer-backdrop`, `.topbar`, `.table-scroll`, `.modal-panel`, the `RowMenu`, `GlossaryTerm` and `SourceTooltip` components, `useModalFocus`.
- Measurable success criteria: at 360, 390, 430 and 844x390 under phone emulation, zero horizontal overflow; drawer text contrast at least 4.5:1 in both themes; `main` at least `viewport - 32` wide at 640 and below; topbar single row at `--topbar-h`; no sticky element covered by the topbar; every text control at least 16 px and every non-exempt control at least 44 px under coarse pointer; every `100vh` paired with `100dvh`.
