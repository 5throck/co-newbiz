---
lang: en
date: 2026-12-09
status: proposed
owner: platform-lead (design), frontend-engineer (implementation), design-system-agent (lint rule), pm (dispatch)
related: docs/design-system/design-guide.md, docs/design-system/design-components.md, docs/design-system/design-accessibility.md, ADR-0065, ADR-0070, ADR-0087, ADR-0088, docs/designs/2026-10-11-ui-label-and-mobile-table-sweep-design.md, docs/designs/2026-10-11-table-column-sizing-system-design.md, docs/designs/2026-12-09-primary-button-class-cleanup-design.md
spec: 2026-12-09-narrow-viewport-table-overflow-design
---

# Design — Narrow-Viewport Table Overflow (WACC page, Company Financials, 44-Table Sweep)

## Problem

A 375px device-emulation check on 2026-12-09 found two pages that widen beyond the viewport:

1. `/projects/{id}/wacc` rendered a 675px layout. A table about 697px wide sits outside a horizontal scroll container.
2. `/companies/{companyId}` has a financials table (`app/web-next/app/companies/[companyId]/page.tsx:246`) with no `.table-scroll`. It was 221px with current data, but its year columns are data-driven, so more years will overflow.

The system convention (ADR-0088, `design-components.md`) is: any table with 4+ columns or long cells lives inside `.table-scroll` (`app/web-next/app/styles.css:3515`), with a `tmin-*` helper when the table is `table-fixed-pct`.

## Evidence (read-only, `main` at `e82cb264`)

### Convention as implemented

- `.table-scroll { position: relative; overflow-x: auto; max-width: 100%; min-width: 0 }` (`styles.css:3515`). Its `:focus-visible` outline is styled at `styles.css:4407`.
- At `max-width: 640px`, `.table-scroll .data-table:not(.table-fixed-pct)` becomes `display: table; width: max-content; min-width: 100%` (`styles.css:4390`). `table-fixed-pct` tables keep their colgroup shares and scroll below `--table-min` (`.tmin-32` to `.tmin-80`, `styles.css:2723-2728`).
- A bare `.data-table` at the same breakpoint becomes `display: block; max-width: 100%; overflow-x: auto` (`styles.css:4383`). So a bare table is not left wholly unprotected. It scrolls itself, but with four weaknesses:
  - it is not keyboard focusable (no `tabindex`, no region);
  - `display: block` on a `<table>` can drop table semantics in some assistive technology;
  - `max-width: 100%` does not stop a grid or flex parent with the default `min-width: auto` from widening (the likely cause of the 675px layout, not yet measured);
  - it does not apply above 640px, so a 700-1000px viewport is uncovered.
- The accessible scroll-region pattern, used in 111 of 133 same-line `className="table-scroll"` sites, is `role="region"`, `aria-label={tc("dataTableHorizontalScroll")}`, `tabIndex={0}`, plus two `biome-ignore` comments (`useSemanticElements`, `noNoninteractiveTabindex`). Example: `app/projects/[id]/sites/page.tsx:103`, `components/wacc/BetaPanel.tsx:287`. The remaining 22 probably carry the attributes on following lines. Task F1 verifies this.

### Inventory (scratch script `/tmp/table-overflow-sweep/sweep.py`, outside the repo)

Heuristic: for each `<table` in `app/web-next/{app,components}/**/*.tsx`, look back 14 lines for `table-scroll`, `overflow-x-auto`, `overflow-auto` or `overflow-x`. Column count is the `<th>` count of the first row, else the `<td>` count.

| Measure | Count |
|---|---|
| `<table` elements | 179 |
| Inside an overflow wrapper | 135 (132 `.table-scroll`, 3 raw `overflow-x-auto`) |
| **Not inside any overflow wrapper** | **44** |
| Tables without `.data-table` | 0 (every table uses the base class) |

The 44 break down by risk:

| Tier | Rule | Count | Sites |
|---|---|---|---|
| R1 | 5 or more columns, or long free-text cells | 15 | proxy-chain:220, permits:106 and 119, timeline:38, reports:182, companies:63, GateDecisionPanel:1500, DataTab:181, BusinessCaseStage:741, DealStructureStage:900, SizingCharts:197, RegistryStatus:55, SynergyScoreEvidence:128, GovernanceSections:31, OpsSections:24 |
| R2 | 3-4 columns, static headers | 21 | opportunities/[id]:729, agent-runs:69 and 89, comp-parity:192, GateDecisionPanel:1001 and 1441, GateIntegrity:275, IcReviewStage:430, EvalTab:174 and 247, GroupPanels:100, ProfileBasicTabs:245 and 280, MarketReport:138, SizingGrowthTabs:239, SizingStructureTab:43, CalibrationPanel:321, SizingAnalysisTabs:161 and 233, SizingScenarioCharts:43, **WaccPanel:1564** |
| R3 | 1-2 columns (key-value; the 1-column counts are probably header-less parse artefacts) | 8 | benchmarks:172, **companies/[companyId]:246 (data-driven columns, escalate to R1)**, DealStructureStage:519 and 631, SizingStructureTab:24, SizingScenarioCharts:128, AiEvalVersionPanel:46, NotificationDetailDrawer:54 |

Data-driven widths: only `companies/[companyId]:246` (one column per fiscal year). Every other site has a static header set, so width risk comes from long cell text, not column count. Cells in dynamic data (company names, source strings) are unbounded, which is why R2 is not safe.

Heuristic limits: a wrapper more than 14 lines above the `<table` is reported as missing (false positive for the sweep). A wrapper that closed before the table is reported as present (false negative). Task F1 re-checks each of the 44 by reading the surrounding JSX before editing.

### The two reported tables

- **WACC.** `WaccPanel.tsx:1564` (`waccReference`, 4 columns: parameter, reference value, source and date, action) is bare, inside `section.market-section`. The row and header classes in the report (`py-1.5 px-1.5`, `text-left text-[color:var(--muted-fg)]`) belong to `DerivationTable.tsx:22` and `BetaPanel.tsx:293`, not to the 1564 table. `BetaPanel` is already wrapped in `.table-scroll`. `DerivationTable.tsx:17` is wrapped in a raw `overflow-x-auto` div, which has no `min-width: 0`, no region role and no tabindex. `WaccPanel.tsx:2008` and `2159` have the same raw wrapper. The browser check did not say which element carried the 697px width, so there are three candidates: the bare table at 1564, or either raw wrapper widened by its parent. The first implementation step is therefore to measure, not to guess.
- **Company financials.** `page.tsx:246`, a bare `data-table` with `th.col-num` per year. `.col-num` is `white-space: nowrap` (`styles.css:3528`), so each year column has a floor width and the table cannot shrink.

## Design

### Fix pattern

Wrap in `.table-scroll` using the repo's accessible pattern, keeping the existing `table` classes:

```tsx
{/* biome-ignore lint/a11y/useSemanticElements: keyboard-scroll affordance shared by every table-scroll region */}
{/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-focusable */}
<div className="table-scroll" role="region" aria-label={tc("dataTableHorizontalScroll")} tabIndex={0}>
  <table className="data-table ...">...</table>
</div>
```

Per table:

| Table | Wrapper | Table classes | Notes |
|---|---|---|---|
| WaccPanel:1564 | `.table-scroll` (region) | keep `data-table`; add `table-fixed-pct tmin-48` only if a `ColGroup` is added, otherwise leave content-sized | Content-sized is the smaller change: the mobile rule at `styles.css:4390` already gives `width: max-content; min-width: 100%`. Reuse `tc("dataTableHorizontalScroll")`. Do not invent a new label key. |
| DerivationTable:17, WaccPanel:2008 and 2159 | Replace raw `overflow-x-auto` with `.table-scroll` (region) | unchanged | Gains `min-width: 0`, the focus ring and the keyboard region. This is the only change that brings 3 existing tables to the accessible pattern. |
| companies/[companyId]:246 | `.table-scroll` (region) | keep `data-table`, no `tmin-*` | Data-driven columns suit content sizing. A `tmin-*` floor would be arbitrary. |

Sticky behaviour: `.invest-summary-table` and `.longlist-table` use a sticky row-header column inside `.table-scroll` (`styles.css:4495`). None of the 44 needs it. Do not add sticky columns in this change, because it would be a new pattern. The company financials table is the one candidate (account column, 4+ years). Raise it as a follow-up under decision D5, not here.

Wrapper placement: put the wrapper directly around `<table>`, inside the `section` or card. Do not add `min-width: 0` utility classes to ancestors. If the Preview measurement shows an ancestor grid or flex item still widens the page after wrapping, fix that ancestor with the existing layout helper for the container, and record it as a finding.

### Accessibility notes (ADR-0065, `design-accessibility.md`)

- Scrollable region: `role="region"` with an accessible name, `tabIndex={0}`, visible focus ring (`styles.css:4407`). This gives WCAG 2.1.1 keyboard reach and 2.4.7 focus visibility.
- Keep `<caption className="sr-only">`. A wrapped table must not lose its caption or `aria-label`; the region name describes scrolling, the caption describes the data.
- The region label is shared and generic. Where a page has two or more regions, screen-reader users hear the same name twice. Existing pages already live with this; do not fix it here (decision D4).
- Reflow (WCAG 1.4.10): at 320 CSS px wide, content must not need two-dimensional scrolling except for data tables, which are the permitted exception. The goal is therefore that the document does not scroll horizontally; only the region does.
- Color and theme: no new colors. The focus ring uses `--accent`, which is defined in both themes.

### Design-lint rule

Proposed rule `table-outside-scroll`: for each `<table` in `app/web-next/**/*.tsx`, require `table-scroll` within the 14 preceding lines (the sweep window), else report `file:line: table not inside .table-scroll (ADR-0088)`. A second sub-rule flags `overflow-x-auto` immediately wrapping a `<table` and points to `.table-scroll`.

False-positive risk, as measured: the sweep's window logic already misclassifies an unknown number of cases in both directions, and 135 of 179 hits pass. Specific risks:

- a table inside a component that its caller wraps (cannot be seen per file);
- a wrapper more than 14 lines above (long `<caption>` or conditional JSX);
- an intentionally unwrapped 1-2 column key-value table;
- the existing rule at `design-lint.ts:194` parses with a `[\s\S]*?` regex, so extending the same regex style is cheap but shares its fragility.

Mitigations: start as a warning, scope it to changed files in the change-set (matching how `frontend-engineer` runs design-lint), support an explicit `design-lint-ignore table-scroll: <reason>` comment on the line above, and promote to an error only after the baseline reaches zero. Recommendation: add it, warning-level, after the sweep PRs land (decision D3).

## Preview Verification (ADR-0070)

Run against a dev server on 7748, never 7749. Measure before and after each PR, in light and dark themes.

| Page | Route | Why |
|---|---|---|
| WACC | `/projects/{id}/wacc` | reported defect, three candidate elements |
| Company detail | `/companies/{companyId}` | reported defect, data-driven columns |
| Per rollout PR | the routes of the files in that PR | R1 pages first |

Procedure per page and per width (1280px and 375px, device emulation):

1. `document.documentElement.scrollWidth === window.innerWidth` (the pass criterion; `scrollWidth <= innerWidth` is not accepted if it is smaller because of clipping).
2. List every element where `scrollWidth > clientWidth` and `overflow-x` is `visible`; none may remain except inside `.table-scroll`.
3. Each `.table-scroll` region on the page: `scrollWidth > clientWidth` at 375px for wide tables, `tabIndex === 0`, accessible name present; Tab reaches it and the focus ring is visible; arrow keys scroll it.
4. At 1280px: no visual change (table width equals its previous width within 1px, no new scrollbar when the table fits).
5. Record before and after numbers (document `scrollWidth`, widest table `offsetWidth`) in the PR body.

For the WACC page, run step 2 first, before any change, to name the element that carries the 697px width. If the culprit is a raw `overflow-x-auto` wrapper inside a grid or flex parent, the fix is the `.table-scroll` swap plus the ancestor check described above, not a wrap of the 1564 table alone.

## Rollout

| PR | Files | Content |
|---|---|---|
| F1 | none (scratch only) | Reproduce the sweep with a corrected window, verify the 44 by reading JSX, measure the WACC culprit. Output goes into the PR F2 body, not a file. |
| F2 | `components/wacc/WaccPanel.tsx`, `components/wacc/DerivationTable.tsx`, `app/companies/[companyId]/page.tsx` | The two reported tables plus the 3 raw `overflow-x-auto` wrappers. |
| F3 | R1 sites (15): proxy-chain, permits, timeline, reports, companies list, GateDecisionPanel, DataTab, BusinessCaseStage, DealStructureStage, SizingCharts, RegistryStatus, SynergyScoreEvidence, GovernanceSections, OpsSections | Wrap and verify at 375px. May split by directory if the diff is large. |
| F4 | R2 and R3 sites (29) | Wrap; R3 key-value tables may take a documented ignore comment if they cannot overflow. |
| F5 | `scripts/co-newbiz/design-lint.ts` plus its test | `table-outside-scroll` rule, warning level, after F2-F4 are merged so the baseline is known. |

Sequencing note: another change set (the `note` class cleanup, PR D-4) is editing UI files and may touch `WaccPanel.tsx` and the company page. F2 must be cut after D-4 merges, per the sequential-branch rule, to avoid conflicts. Under the Design Gate (ADR-0074) this document is Row 0; each PR carries its spec reference.

## Decisions needing user approval

1. **Scope of the sweep.** Fix only the 2 reported tables (F2), or all 44 (F2-F4). Recommendation: all 44, in the PR order above. The bare-table fallback at `styles.css:4383` hides the problem on most pages today, but leaves keyboard and semantics gaps and fails between 641px and the table width.
2. **Raw `overflow-x-auto` wrappers.** Replace the 3 with `.table-scroll`. Recommendation: yes. It is the only way these tables get `min-width: 0`, the focus ring and the keyboard region.
3. **Design-lint rule.** Add `table-outside-scroll` at warning level after the sweep. Recommendation: yes, warning first, promote to error when the baseline is zero. Alternative: no rule, rely on review; rejected because this defect has recurred.
4. **Region label uniqueness.** Keep the shared `dataTableHorizontalScroll` label, or require a table-specific name. Recommendation: keep the shared label for now. A per-table name needs about 130 translation keys in ko and en and is a separate change.
5. **Sticky first column for company financials.** Add it now or defer. Recommendation: defer. It is a new pattern for this table and belongs with a data-table review, not with an overflow fix.
6. **Fix the bare-table CSS fallback.** Remove or leave the `.data-table { display: block }` rule at `styles.css:4383`. Recommendation: leave it for now. After F4 it is unused for tables and can be removed in a later cleanup, once the lint baseline is zero.

## Risks

- **Culprit not yet proven.** The 697px source on the WACC page is one of three candidates. If F2 only wraps the 1564 table and the page still widens, the ancestor is the cause. Mitigation: measure first (F1, Preview step 2).
- **Heuristic accuracy.** The 44 count comes from a 14-line window. The true number may differ by a few. Mitigation: F1 re-reads each site.
- **Desktop regressions.** Wrapping adds `overflow-x: auto`, which can show a scrollbar where a table fits only by a pixel, and can clip dropdowns or tooltips that overflow the table. Mitigation: Preview step 4, and check any cell with a popover.
- **Merge conflicts** with the active `note` class cleanup on `WaccPanel.tsx` and the company page. Mitigation: sequence F2 after D-4.
- **Lint false positives** annoy authors and train them to add ignore comments. Mitigation: warning level, changed-files scope, reason required on every ignore.
- **Measurement gap.** This design is read-only. No browser run, no CSS change and no CI result backs the fix pattern yet; all widths above come from the 2026-12-09 report.
