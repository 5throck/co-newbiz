---
lang: en
date: 2026-12-09
status: implemented
owner: platform-lead (design), design-system-agent (classification, lint rule 9), frontend-engineer (implementation), pm (dispatch)
related: docs/design-system/design-guide.md, docs/design-system/design-components.md, docs/design-system/design-accessibility.md, ADR-0088, ADR-0119, ADR-0121, docs/designs/2026-12-09-primary-button-class-cleanup-design.md, docs/designs/2026-12-09-note-line-and-double-submit-design.md
spec: 2026-12-09-undefined-class-cleanup-design
---

# Design — Undefined Class Cleanup (47 Class Tokens) and a General Design-Lint Rule 9

> **Approval**: Decisions D1-D7 approved by the user on 2026-12-09. Implementation is sequenced in bundles A to E, in order; status stays `approved` until merge.

## Problem

`className="…"` literals in `app/web-next` use class tokens that have **no rule in `app/web-next/app/styles.css` and are not Tailwind utilities**. They render as nothing. Two earlier designs fixed the button family (`primary-button`, `outline-button`, design-lint rule 8) and `note-line`. Both left the rest as a follow-up. This design triages all of it.

Two of the tokens matter visually: `num` (56 uses) and `note` (61 uses). The other 45 are 1–8 uses each.

## Sweep (reproduced, method)

Reproduced at `5f600634`. The scratch script is `/tmp/undefined-class-sweep/sweep.ts` (outside the repo, not committed). Method:

1. Walk `app/web-next/{app,components,lib}/**/*.tsx` (398 files).
2. Read every **static** `className="…"` literal (no `{}` and no `${}`). Split on whitespace. Drop tokens that contain `[ ] ( ) =` (Tailwind arbitrary values and split fragments).
3. Defined set A: every `.name` in `styles.css` (816 names).
4. Tailwind set B: compile `@import "tailwindcss"` with `@tailwindcss/node` (`compile(...).build([token])`) from `app/web-next/node_modules`, and accept a token only if the output contains the escaped selector `.token` followed by a non-word character. A substring test is wrong: the compiled preamble contains `--tw-numeric-*` and `monospace`, which falsely "defined" `num` and `mono` on my first run.
5. Undefined = in neither A nor B.

Result: **47 undefined tokens, 192 uses, 56 files.** This matches the earlier design's list of about 45 (it also finds `ic`, which that design folded into "1 each").

Known limits of the sweep: dynamic `className={…}` and template literals are not scanned; tokens built by `cn()` or `clsx()` are not scanned; a class that exists in `styles.css` but under the wrong parent selector counts as defined (for example `.col-num`, see below).

## Inventory and classification

Classes: **(a)** an existing design-system class or utility was intended, map to it. **(b)** a real missing style that belongs in the design system. **(c)** a dead marker class, delete. **(d)** a test hook, move to `data-testid`.

Confidence: **H** I read the usage line and the target is clear. **M** I read one usage line and inferred the intent. The engineer confirms each M row by reading the file before editing. Counts are uses.

### Tokens with real visual impact

| Token | Uses | Files | Class | Action |
|---|---:|---|---|---|
| `num` | 56 | `proxy-chain/page.tsx` (10), `companies/[companyId]/page.tsx` (2), `BepAnalysisPanel.tsx` (6), `BusinessCaseStage.tsx` (28), `ValuationMethodology.tsx` (8), `WaccPanel.tsx` (2) | (a) H | Rename to `col-num`. Do not define `.num`. See D1. |
| `note` | 61 | 17 files, 12 of them under `app/` (`portfolio-view` 9, `debt` 9, `backtest` 8, `risk-heatmap` 4, `milestones` 4, `comp-parity` 3, `sites` 3, …) | (b) H | Replace with the existing caption utilities. See D2. |

### Mapped to an existing class or utility

| Token | Uses | Files | Class | Action |
|---|---:|---|---|---|
| `pre-wrap` | 5 | `proposals/[id]/confirm/page.tsx` (4), `GateDecisionPanel.tsx` (1) | (a) H | `whitespace-pre-wrap`, the form used in 12 other places. Visible change: line breaks in the proposal rationale and diff values now show (they collapse today). |
| `mono` | 3 | `companies/[companyId]/page.tsx` (2), `FinancialAnalysisPanel.tsx` (1) | (a) H | `font-mono`. `proxy-chain/page.tsx:227` already uses `font-mono` for the same kind of text. |
| `chip` + `gray` | 4 + 4 | `agent-runs` (1), `backtest` (1), `timeline` (2) | (a) H | `status-chip status-gray`. The sibling cell at `agent-runs/page.tsx:55` already uses it. The `chip gray` span currently renders as plain `—`. |
| `grid-1` | 1 | `DealStructureStage.tsx:803` | (a) H | Delete the token. The element already has `grid`, and one implicit column is the default. |
| `grid2e` | 3 | `comp-parity`, `permits`, `risk-heatmap` | (a) M | Two equal columns: `grid grid-cols-1 md:grid-cols-2 gap-4`. `md:grid-cols-2` is used in 12 places. The engineer checks that the two children are meant to sit side by side. |
| `stale-badge`, `fresh-badge` | 1 + 1 | `DataTab.tsx:146,150` | (a) M | `status-chip status-amber` and `status-chip status-green`, each keeping its text label (never colour-only, P5). |
| `inbox-age` | 1 | `InboxList.tsx:64` | (a) M | Caption pattern from D2. |
| `benchmark-card-meta` | 1 | `benchmarks/page.tsx:157` | (a) M | Caption pattern from D2. |
| `review-count-flag` | 1 | `ReviewBuckets.tsx:209` | (a) M | The text "confirm needed" is already there. Use the amber foreground token if `design-tokens.md` has one (the engineer verifies the name), otherwise the caption pattern. |
| `form-grid` | 1 | `debt/page.tsx:243` | (a) M | Tailwind grid utilities that match its children (it has `mb-2`). Not `pat-form-grid`, which belongs to connected-apps. |

### Real missing styles (proposed rules)

| Token | Uses | File | Class | Proposal |
|---|---:|---|---|---|
| `callout-warn` | 1 | `proxy-chain/page.tsx:331` | (b) M | The data-dependency warning has a bold title, so it is not colour-only. Only 1 use, so recommended: utilities on that one `<div>` using the amber token pair (names confirmed against `design-tokens.md`), no new class. The alternative is a shared rule under the existing `wiki-callout` conventions. |
| `invest-item-error` | 3 | `GreenfieldStage.tsx:2446,2617,2622` | (b)+(d) H | Already has `role="alert"` and a `data-testid`. Style with `text-[color:var(--red-fg)]` (the same token as `TargetCostingPanel.tsx:149`). Three unit tests assert the class string (see (d)). |
| `report-preview` + `prose-lite` | 1 + 1 | `reports/page.tsx:164` | (b) M | The preview injects raw HTML, which renders flat under Tailwind preflight (no heading sizes, list markers or paragraph spacing). Needs a scoped rule for descendants (`h1..h3`, `p`, `ul/ol`, `table`). The only truly new rule in this design. Decision D5. |
| `deal-overview-flow`, `deal-overview-facts` | 1 + 1 | `deals/[id]/page.tsx:291,358` | (b) M | `<dl class="… m-0">` with no layout. `lib/deal-overview-view.ts` builds the data. Needs a `dt/dd` layout: either `grid grid-cols-[auto_1fr] gap-x-4 gap-y-1` utilities or a rule. The engineer checks `design-screens.md` first. |
| `procedure-viewer`, `procedure-layers`, `procedure-step-body`, `procedure-thresholds`, `threshold-row` | 1 each | `ProcedureViewer.tsx:27–46` | (b)/(c) M | One component, five unstyled parts. Decide as one unit: either one small rule block, or delete all five and keep existing utilities. Read the file first. |
| `raw-key-details`, `raw-key-list` | 2 + 1 | `RawKey.tsx`, `BusinessCaseStage.tsx:1955` | (b)/(c) M | A `<details>` disclosure and its list. Either use the existing disclosure pattern or delete the markers. Read `RawKey.tsx` first. |
| `stage-step-name`, `stage-stepper-compact-label` | 2 + 1 | `StageFrame.tsx`, `CommitteeProgress.tsx` | (c)/(b) M | Text spans in steppers. Delete unless the stepper looks wrong without a weight or size, which the preview step checks. |

### Dead markers (delete)

| Token | Uses | Files | Class |
|---|---:|---|---|
| `market-page` | 8 | `proxy-chain`, `financial-analysis`, `pmi`, `wacc`, `partnership`, `reports`, `companies/[companyId]`, `companies` (all on `<main>`) | (c) H |
| `admin-console-page` | 6 | `admin/page.tsx`, `admin/gate-integrity`, `admin/system-mode`, `AdminGuard.tsx` (2), `AdminConsole.tsx` | (c) H |
| `chip-row` | 1 | `deals/[id]/page.tsx:246` (already `flex flex-wrap items-center gap-2`) | (c) H |
| `cap-s3` | 1 | `CapabilityJudgementDialog.tsx:127` (already carries inline style and `mt-2 p-2`) | (c) H |
| `tab-nav-item` | 1 | `TabNav.tsx:55` (`.tab-nav button` already styles it) | (c) H |
| `diagram-flow`, `sizing-version-bar`, `sizing-report` | 1 each | `SynergyFlowDiagram.tsx`, `MarketReport.tsx`, `SizingReport.tsx` (paired with the defined `market-section`) | (c) M |
| `committee-minutes-view`, `data-tab`, `glossary-form`, `glossary-lint-queue`, `staging-list`, `dry-run-detail`, `dry-run-suggestion` | 1 each | wrappers that already carry utilities (`mt-6`, `flex flex-col gap-6`) | (c) M |

Deleting a wrapper class keeps the element and its other classes. Where a class is the only `className`, the attribute is removed (rule 7 only concerns `<button>`).

### Test hooks (move to `data-testid`)

Verified by `grep` over `tests/`:

| Token | Test | Action |
|---|---|---|
| `invest-item-error` | `tests/unit/greenfield-tabs.test.ts:191-192`, `tests/unit/greenfield-investment-save.test.ts:342` | Assertions move to the existing `data-testid="invest-sim-*-error"` values. |
| `opp-funnel-table` | `tests/unit/s2-funnel-action-column.test.ts:17` | Add `data-testid="opp-funnel-table"`, change the assertion, drop the class from the element. |
| `review-count-state` | `tests/unit/s67-review-strip.test.ts:74` | Add `data-testid="review-count-state"`, change the assertion, drop the class. |

These tests read source text, not rendered DOM. Each is edited in the same commit as its source line, so no commit leaves a red test.

### Precedent

The `.helper-note` removal (`styles.css:1223`, 2026-08-26) and ADR-0121 (one shared primitive) are the basis for D1, D2 and the "delete rather than define" default used for every (c) row and the single-use (b) rows.

## Decisions

### D1 — `num` → `col-num`, rolled out per file (recommended)

What the pages expect: every `num` is a numeric table column (21 `<th>` and 32 `<td>` on a line-level count; the other 3 are on lines with several `className`s and are checked during implementation). All 6 files use `.data-table`, and every use is paired with `mono-num` (`tabular-nums` plus `--font-mono`, `styles.css:1515`). So digit alignment is already right. What is missing is `text-align: right`.

What `col-num` does (`styles.css:3528`): `.data-table .col-num, .report-table .col-num { text-align: right; white-space: nowrap; }`. The `.data-table th` and `td` default is left (ADR-0088 revision, `styles.css:2692-2704`). The design guide (`design-guide.md:134`) says "numeric columns right via `.col-num` (header+cell)". So the rename gives the guide-compliant result and needs no new CSS.

Rejected: defining `.num` as an alias. It is a second name for an existing rule (ADR-0121) and keeps the wrong name alive in 56 places.

Visual risk of the rename (56 cells change from left to right, plus `nowrap`):

| Risk | Where | Mitigation |
|---|---|---|
| Cells holding text, not a number, get right-aligned: `r2WithCorrelation`, the CI range `a – b`, and `—` placeholders | `proxy-chain/page.tsx:259,346` | Read each cell. Right-aligned is acceptable for short strings in a numeric column. Keep `num` off any cell that holds a sentence. |
| `white-space: nowrap` widens a column and pushes the table past 375px | tables with `ColGroup` fixed widths (`tmin-*`, `table-fixed-pct`) | The two checked tables (`proxy-chain`, `BepAnalysisPanel`) sit in `.table-scroll`; the engineer confirms the other four. Verify at 375px that the scroll works and no page-level overflow appears. |
| A header right-aligned over cells that stay left | `BusinessCaseStage.tsx` (28 uses, 6 tables) | Rename `th` and `td` of the same column together. Review each table header row against its cells. |

Rollout (limits regression): one PR for `num`, but **one commit per file**, smallest to largest: `WaccPanel.tsx` (2), `companies/[companyId]/page.tsx` (2), `BepAnalysisPanel.tsx` (6), `ValuationMethodology.tsx` (8), `proxy-chain/page.tsx` (10), `BusinessCaseStage.tsx` (28). Each commit is previewed before the next, so a regression is a one-commit revert.

### D2 — `note` → existing caption utilities, not a new rule (recommended, needs approval)

What the pages expect: muted, small meta text. The 61 uses are: inline `<span class="note">` after an `<h2>` heading, `<p class="note mt-2">` paragraphs (`debt:234`, `portfolio-view:177`), `<div class="note">` under a name in a table cell (`sites:111`), `<span class="note">—</span>` placeholders, and a heatmap cell label (`risk-heatmap:139`). Today they render at body size and `--fg`, and the heading spans inherit the **h2 size and weight**. So the change makes them smaller and muted. That is the intended rendering.

Replacement: `text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]`, the same pair as the most common note pattern in the app (`design-guide.md` "Sub-label / meta"; the note-line design counted 98 uses of the `mb-2` form). Extra rules:

- Keep existing margin utilities (`mt-2`, `ml-1`) and existing inline `style`.
- On `<h2><span class="note">` cases (`portfolio-view:111`, `backtest:139`, and the same shape elsewhere) add `font-normal`, otherwise the span keeps the heading's bold weight.
- **Exception, `risk-heatmap/page.tsx:139`**: the label sits on a tinted RAG cell and already sets its own `fontSize`. `--muted-fg` on a tinted background may fail 4.5:1. Do not add the muted colour there. Keep the default foreground (current behaviour) and measure the pair in both themes (WCAG 1.4.3).

Why utilities and not `.note { … }`: it follows the `.helper-note` removal and ADR-0121, adds no class and no CSS, and keeps rule 9 simple. Why not a `<Note>` component in `ui.tsx`: it would be a new shared component for a text span, with no behaviour to share.

Honest cost: 61 edits with a long repeated string. The alternative is a single `.note` rule in `styles.css` using the same two tokens (3 lines, near `.text-label`, `styles.css:1508`). It is simple but reverses the `.helper-note` decision, so it needs explicit approval and an ADR-0121 note.

Rollout: one PR, **one commit per file** (17 files), previewed per page. The `note-line` call sites (`proxy-chain:194,257`, `WaccPanel.tsx:1518`) are a different token and belong to the note-line design.

### D3 — Delete dead markers instead of defining them (recommended)

All (c) rows. A marker with no CSS and no test reader has no purpose. Defining about 20 one-use classes would add 20 untested rules to a stylesheet that is already 4,000+ lines. Where a deleted token was the only class on an element, drop the `className` attribute.

### D4 — Test hooks become `data-testid` (recommended)

Class names are styling, and styling can change. `data-testid` is the project's existing hook (used at `GreenfieldStage.tsx:2446` and `portfolio-view/page.tsx:177`).

### D5 — `report-preview` / `prose-lite` (needs approval)

1. **Scoped rule** (recommended): `.report-preview h1..h3, p, ul, ol, table` with token values (`--fs-*`, spacing tokens), about 12 lines in `styles.css`. Needed because the HTML is not authored with utilities.
2. Delete both and accept a flat preview. Not recommended: it hides how the saved report will look.

### D6 — Design-lint rule 9: generalize rule 8 (recommended: yes, ship in the last PR)

Rule: every static `className="…"` token must be (i) a selector in `styles.css` (comments stripped, as rule 8 does), or (ii) a valid Tailwind v4 utility, or (iii) on a small allowlist.

Implementation sketch (not built here):

- File: `scripts/co-newbiz/design-lint.ts`, `@version 1.7.0`, new item 9 in the header. Owner `design-system-agent`. `scripts/design-lint.ts` (delivered by `templates/common`) stays untouched.
- Tailwind check: collect all candidate tokens, compile once with `@tailwindcss/node` (from `app/web-next/node_modules`), call `build(allTokens)` once, and test each token with the same escaped-selector match as the sweep. One compile, not one per token.
- If `@tailwindcss/node` cannot be imported, the rule **fails loudly** ("install web-next dependencies"). A silent skip would give a green lint that checks nothing.
- Rule 9 skips tokens that rule 8 already reports (names matching `btn|button`), so one defect gets one message. Rule 8 stays as is.
- Message: `<file>:<line>: class "<token>" has no rule in styles.css and is not a Tailwind utility — use a defined class or utilities, or data-testid for test hooks`.

False-positive risks:

| Risk | Handling |
|---|---|
| Tailwind markers that emit no CSS: `group`, `peer`, `dark`, `not-prose`, `container` | Allowlist; `group/*` and `peer/*` matched by pattern. |
| Third-party class names (`echarts`, `recharts-*`, `leaflet-*`) in static literals | Prefix allowlist, added only for a real case. The sweep finds none today. |
| Classes toggled by JS and defined only in CSS | Pass (they are defined). |
| Class defined only inside a CSS comment | Flagged (correct, comments are stripped). |
| Token defined in CSS but under the wrong parent (`.col-num`) | **Not detectable.** Known false negative, recorded as "could not verify". |
| Template literals and `className={…}` | Not scanned (same limit as rules 7 and 8). Recorded as "could not verify". |
| Compile cost in `bun run design:lint` | One compile; measure during implementation, budget 2s. |

Timing: the rule cannot pass until the cleanup is done, so it lands in the **last PR** (PR-5). It is developed early on a branch to prove that it fails on exactly these 47 tokens (as the rule 8 design did), then merges green after the cleanup. Rejected: shipping first with a baseline or allowlist of today's 47 tokens. A baseline file rots and lets the cleanup stall.

Tests: a new `describe` in `tests/unit/r2c-system-quality.test.ts` with the temp-fixture pattern. (a) `className="num"` fails. (b) `className="col-num mono-num"` passes. (c) `className="mt-2 flex"` passes (Tailwind only). (d) `className="group"` passes (allowlist). (e) `className="btn-primary px-1.5"` passes (a dot in a utility name; the first sweep draft got this wrong). (f) a token that appears only in a CSS comment fails.

### D7 — PR split (recommended)

| PR | Content | Visual change |
|---|---|---|
| PR-1 | Delete (c) markers; (d) test-hook moves | None. Tests prove the hooks still work. |
| PR-2 | (a) small mappings (`pre-wrap`, `mono`, `chip gray`, `grid-1`, `grid2e`, `stale/fresh-badge`, `inbox-age`, `benchmark-card-meta`, `review-count-flag`, `form-grid`) and (b) `invest-item-error`, `callout-warn` | Yes, small, about 10 screens |
| PR-3 | `num` → `col-num`, one commit per file | Yes, 6 files |
| PR-4 | `note` → utilities, one commit per file; (b) `report-preview`, `deal-overview-*`, `procedure-*`, `raw-key-*` per D5 | Yes, about 20 screens |
| PR-5 | Design-lint rule 9 plus tests | None (green on merge) |

Sequential Branch Dependency Rule: PR-N merges before PR-(N+1) opens, since all five touch shared `/sync` pipeline files.

## Accessibility

This is the workspace ADR-0065 Accessibility section, cited from `docs/governance/agents/execution-plan-templates.md` §5.1. The project's own `docs/adr/0065` is a different ADR.

- **Target level**: WCAG 2.1 AA, both themes.
- **Contrast (1.4.3)**: D2 uses `--muted-fg` at `--fs-caption`, the same pair as the 200+ existing notes. The one exception is the heatmap label (D2), which keeps the default foreground and is measured in both themes. Chip and badge conversions use the existing `status-*` pairs. No hex values.
- **Not colour-only (1.4.1; Onyx P5; FR-SYS-05)**: `stale-badge` / `fresh-badge`, `review-count-flag` and `invest-item-error` keep their text. `invest-item-error` keeps `role="alert"`.
- **Info and relationships (1.3.1, 1.3.2)**: `col-num` changes presentation only. Table semantics (`<th scope="col">`, `<caption>`) and DOM order are untouched.
- **Reflow (1.4.10)**: `nowrap` from `col-num` must not cause two-dimensional scroll. Tables stay in `.table-scroll` (`role="region"`, `aria-label`, `tabIndex={0}` for keyboard scroll). Checked at 375px.
- **Text spacing (1.4.12)**: heading-inline notes shrink. No fixed heights are introduced.
- **Dead-marker deletion**: removing classes cannot change the accessibility tree. The accessibility-tree snapshot before and after must be identical for PR-1 pages.
- **Landmarks**: deleting `market-page` and `admin-console-page` leaves the `<main>` element in place. Rule 3 (one `<main>` per file) is re-run.
- **Verification method**: `bun run design:lint` (rules 1–9), the unit tests, an accessibility-tree snapshot per touched page, an axe-core pass with the `accessibility-audit` skill rules on each previewed page with zero new violations, and a contrast measurement for the heatmap label.

## Preview Verification

Workspace ADR-0070 (Preview Verification note): a UI change is not done until it has been seen rendered. The project's own `docs/adr/0070` is a different ADR.

- **Path**: dev server on port 7748 (never 7749), driven with the Playwright browser tools (`mcp__plugin_playwright_playwright__browser_*`), or the openchrome tools if Playwright is unavailable. Log in as a non-viewer project member. Writes go to the dev DB only. Use a project that has data in every stage (proxy-chain links and calibration, BEP, valuation, WACC), since empty tables hide the alignment change.
- **Breakpoints**: desktop 1280×800 and mobile 375×812. Both themes for pages with colour changes.
- **Method**: take the **before** screenshots from `main` (`5f600634`) first, then the **after** screenshots from the branch, with the same project, tab and viewport, and attach pairs to the PR. Compare by eye and with `ui_diff_check` where available.

Before and after screenshot list for `num` (PR-3), at 1280 and 375:

1. `/projects/{id}/proxy-chain` (links table: elasticity, R² and correlation columns; calibration table: coefficient, R², CI columns).
2. `/companies/{companyId}` (year columns).
3. `/projects/{id}/business-case` BEP analysis (`BepAnalysisPanel`), the S8 tables in `BusinessCaseStage` (six tables, one shot each), and `ValuationMethodology`.
4. `/projects/{id}/wacc` (the two `num` columns).

For each: the header and cells of the same column are right-aligned together, digits still line up, no page-level horizontal scroll at 375, and `.table-scroll` still scrolls by keyboard (Tab to the region, arrow keys).

Before and after screenshot list for `note` (PR-4): `/portfolio-view`, `/projects/{id}/agent-runs`, `…/comp-parity`, `…/risk-heatmap` (check the heatmap cell label in both themes), `…/debt`, `…/backtest`, `…/sites`, `…/milestones`, `…/timeline`, `…/interviews`, `…/reports`, `/onboarding`, plus the five component surfaces (`LearningCorpusPanel`, `IcReviewStepsPanel`, `ShortlistSection`, and the two others in the sweep file list). Check: heading-inline notes become small and normal weight, margins did not collapse, nothing overflows at 375.

PR-1 (no visual change): one screenshot per page group at 1280, plus an accessibility-tree diff that must be empty. PR-2: one screenshot per touched screen; for `pre-wrap`, a proposal with a multi-line rationale that now shows its line breaks.

Keyboard: Tab through each touched table region and each touched interactive element. Evidence for each PR: screenshot pairs, one focus screenshot of a table region, accessibility-tree excerpts, and the `design:lint` output.

## Human-decision boundary

No decision surface changes behaviour. `pre-wrap` makes proposal rationale text show its line breaks, which is a legibility change on the proposal confirmation page (`proposals/[id]/confirm`). It adds no approval or PASS wording and pre-fills nothing.

## Out of scope

- Any behaviour, copy, i18n key, API or DB change.
- Changing `col-num`'s CSS or the ADR-0088 header rule.
- Dynamic `className={…}` expressions (rule 9 does not scan them).
- The double-submit follow-up from the note-line design.

## Acceptance criteria

1. Re-running the sweep script reports `undefinedCount: 0`.
2. The 56 `num` uses are renamed to `col-num`, with `th` and `td` of each column changed together.
3. No static `className` uses `note`; the heatmap label has no muted colour; heading-inline notes have `font-normal`.
4. `bun run design:lint` passes with rule 9 and its fixture cases (a–f in D6).
5. The three test files named under "Test hooks" (four assertions sites) assert `data-testid` and pass; `bun run test` (unit), `bun run typecheck:web` and `bun run lint:i18n` pass. Locale files are byte-for-byte unchanged.
6. Accessibility-tree snapshots for PR-1 pages are identical before and after.
7. Preview evidence (screenshot pairs at 1280 and 375) is attached to PR-3 and PR-4.
8. `git diff --stat` touches no `db/**`, `app/web-next/app/api/**`, `components/ui.tsx` or `locales/**`. `styles.css` changes only for D5 (and `callout-warn` if the user rejects the utility recommendation).

## Test plan

- The sweep script before and after each PR (the count falls as listed).
- Rule 9 fixtures (D6). Rule 8 and rule 7 cases stay green.
- The moved test hooks.
- `bun run design:lint`, `bun run typecheck:web`, `bun run lint:i18n`, `bun run test`.
- The browser steps above.

## Risks

| Risk | Mitigation |
|---|---|
| Right-aligned columns look wrong in one of 6 tables | One commit per file, preview per commit (D1). |
| `nowrap` widens a column and breaks the 375px layout | Tables stay in `.table-scroll`; checked at 375 (D1). |
| Heatmap label loses contrast | Exception in D2; measured in both themes. |
| 61 mechanical `note` edits introduce a typo | One commit per file; `design:lint` and the sweep script after each. |
| (M) rows are misclassified because I read one usage line | The engineer reads each file before editing and records any reclassification in the PR body. |
| Rule 9 fails on a legitimate third-party class | Prefix allowlist, added only for a real case (D6). |
| Rule 9 depends on `@tailwindcss/node` being installed | Fails loudly with an install hint (D6). |
| Five sequential PRs are slow | PR-1 and PR-5 are small and low-risk; the user may merge PR-1 and PR-2 if preferred. |

## Files touched (estimate)

- **UI files: 56** (from the sweep; some overlap between tokens).
- `app/web-next/app/styles.css`: 0 to 2 rule blocks (D5 `report-preview`; `callout-warn` only if utilities are rejected).
- `scripts/co-newbiz/design-lint.ts` and `tests/unit/r2c-system-quality.test.ts`: 2.
- Moved test hooks: 4 files (corrected: 2, see Implementation corrections) (`greenfield-tabs`, `greenfield-investment-save`, `s2-funnel-action-column`, `s67-review-strip`).
- About **63 files** in 5 PRs, plus `/sync` pipeline files in each.

## Review notes (design-system-agent)

- **Examined**: `styles.css` (selector set, `.col-num` at 3528, `.data-table th/td` at 2692-2704, `.mono-num` at 1515, the `.helper-note` comment at 1223), `design-guide.md:134`, `ui.tsx` exports, usage lines for `num`, `note`, `chip gray`, `pre-wrap`, `mono` and the singleton tokens, and `tests/` references to the undefined tokens.
- **Not examined**: rendered output (no server run), `design-tokens.md` token names for amber (to confirm before use), five of the 17 `note` files, and the 3 `num` uses on multi-class lines.
- **Could not verify**: how each (M) row renders today; dynamic `className` expressions; wrong-parent selectors.
- **Needs judgement (user)**: D2 (utilities vs one `.note` rule), D5 (scoped `report-preview` rule), D6 (rule 9 in the last PR), D7 (five PRs).

## Implementation corrections (PR 1, 2026-12-09)

The D-1 implementation found the facts below. All decisions D1-D7 stay unchanged; status stays `approved`.

1. **`invest-item-error` is not a test hook.** No test reads the class. The three unit-test assertions (`greenfield-tabs.test.ts` and `greenfield-investment-save.test.ts`) check `data-testid="invest-item-error"`, which already exists on a different element (`GreenfieldStage.tsx`, about line 2186). The class sits on three `role="alert"` elements that already carry their own testids. PR 2 replaces it with utility classes; it is not moved to `data-testid`.
2. **`tab-nav-item` is not a plain dead marker.** Removing it leaves the TabNav button without any `className`, and design-lint rule 7 then flags the button (rule 7 treats any class as a design class). The button has no styling today, so adding a design class would change its look. The token is held back and settled together with the rule 9 allowlist decision in PR 5. Alternatives: add a real design class, add an explicit rule 7 exemption, or add a rule 9 allowlist entry.
3. **Corrected counts.** D-1 removed 14 dead markers (26 uses in 24 files) and moved 2 test hooks to `data-testid`. Undefined tokens went from 47 to 31. The "4 test sites" figure was 2.
4. **`chip-row` also exists as a mockup-local rule** in `docs/designs/mockups/*.html`. Those files are untouched.

### PR 2 findings (2026-12-09)

PR 2 resolved 12 of the 31 remaining undefined tokens (31 -> 19): `pre-wrap`, `mono`, `chip gray` (both `chip` and `gray`), `grid-1`, `stale-badge`, `fresh-badge`, `inbox-age`, `review-count-flag`, `benchmark-card-meta`, `callout-warn`, `invest-item-error`.

Held back, because any mapping changes the layout:

1. **`grid2e`** stays undefined until a layout decision or the rule 9 allowlist decision in PR 5.
   - `comp-parity` has 4 sibling blocks, two of them conditional forms.
   - `permits` has two bare data tables that would overflow at half width.
   - `risk-heatmap` has a 3x3 grid and a list and would probably work.
2. **`form-grid`** (debt page) stays undefined until a layout decision or the rule 9 allowlist decision in PR 5. Its children are mixed: a fixed-width label, a note span and a flex checkbox label. Suggested mapping: `flex flex-wrap items-end gap-3`.
3. **`ic`** (`deals/page.tsx`, about line 363) looks like a dead marker that was not in the original table. It moves to the next dead-marker batch (PR 3, with `num`).
4. **`tab-nav-item`** remains held back for PR 5.

### PR 5 findings (2026-12-09)

- The 3 held-back tokens (`grid2e`, `form-grid`, `tab-nav-item`) are settled by the rule 9 allowlist (conservative: no layout change). The sweep script therefore still reports 3; design-lint rule 9 reports 0.
- `report-preview` got the scoped rule from D5 (`styles.css`); `prose-lite` was deleted (the scoped rule covers it). `deal-overview-flow`, `deal-overview-facts`, `procedure-*`, `threshold-row`, `raw-key-*`, `stage-step-name` and `stage-stepper-compact-label` were deleted as markers (their children already carry layout classes; no visual change).
- Rule 9 strips CSS comments, which the sweep script does not. It found 4 more tokens the sweep counted as defined only through "removed" comments: `helper-note`, `form-error`, `form-success`, `cell-sub`. They were deleted as dead markers (they already rendered as nothing). One dynamic `className={…}` use of `cell-sub` (`MasterDataSection.tsx`) was removed too.
- Status stays `approved`: acceptance criterion 1 (sweep count 0) is met only through the allowlist, so the allowlisted tokens are a decision for the user to confirm before `implemented`.

### PR 6 findings (2026-12-09, layout PR, meeting memory/meeting-2026-12-09-undefined-class-allowlist.md, option B)

- The rule 9 allowlist no longer carries `grid2e`, `form-grid` or `tab-nav-item`; it holds Tailwind markers only. The sweep script reports 0.
- `grid2e` is now a real rule in `styles.css`: two columns `repeat(2, minmax(0, 1fr))`, `gap: var(--space-3)`, one column at 900px or below (comp-parity, risk-heatmap, permits).
- `form-grid` (debt page) became the existing utilities `flex flex-wrap items-end gap-3`; `pat-form-grid` was not reused.
- `tab-nav-item`: rule 7 flags a class-less `<button>`, so the class stays on the TabNav button and is defined as `.tab-nav .tab-nav-item { cursor: pointer; }` (already set by `.tab-nav button`, so no visual change).
- Before and after screenshots are taken by the PM on dev 7748 (not part of this diff).
