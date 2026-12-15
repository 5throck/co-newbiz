---
title: "S1 4-B / 5-B region tables — shared fixed column grid so columns align across regions, and a clipping-proof step badge"
status: draft
spec: 2026-12-15-s1-geography-table-column-alignment
date: 2026-12-15
last_updated: 2026-12-15
owner: frontend-engineer
related: app/web-next/components/stages/market/GeographyTables.tsx, app/web-next/components/stages/market/SizingCharts.tsx, tests/unit/region-table-column-grid.test.ts, app/web-next/components/stages/market/constants.ts, app/web-next/app/styles.css, tests/unit/sizing-geography-render.test.ts, docs/designs/2026-12-14-s1-geographic-splits-design.md, docs/designs/2026-10-11-table-column-sizing-system-design.md
---

# S1 geography tables — column alignment (incl. region allocation table, section 7)

- **Scope**: display layer only (JSX, one constants module, one CSS rule, tests). No schema, API, MCP, policy or procedure change; no new component, no new token, no new locale key. No ADR required.
- **Design Gate**: small defect fix inside an existing screen that applies an already-accepted pattern (the 2026-10-11 column sizing system: `ColGroup` + `table-fixed-pct`); this note is the registered design record.

## 1. Problem

On `/deals/<id>/s1`, sections **4-B demand pipeline (confidence tier per project)** and **5-B regulatory environment comparison (jurisdiction x item)** split their rows by geography (domestic / overseas by region / unclassified, design 2026-12-14-s1-geographic-splits). Each group renders its own `<table>` with `table-layout: auto`, so each table sizes its columns to its own content. The same logical column (Status, COD target, Source; Jurisdiction, Item, Status, Primary-source check, Source/date) lands at a different x-position in every region, and rows do not line up when the eye moves from one region to the next.

Secondary defect: the circular step badge (`.sizing-step-badge`, "4-B" / "5-B") is `min-width: 1.4rem; height: 1.4rem` with no inline padding. The three-glyph label is wider than 1.4rem, so the text touches (and visually overflows) the rounded edge, and because it is a flex item of `.sizing-step-title` it can also be shrunk by a long title.

## 2. Decision

1. **One column grid per section.** Both tables in `GeographyTables.tsx` adopt the shared column sizing system: `table-fixed-pct tmin-48` plus `<ColGroup widths={...} />` from `components/ui.tsx`. The presets are named constants in `components/stages/market/constants.ts` (the convention the `table-sizing` guard test enforces):
   - `DEMAND_PIPELINE_COL_PCT = [11, 29, 32, 14, 14]` (tier chip, project, status, COD target, source).
   - `REGULATORY_COMPARISON_COL_PCT = [14, 18, 28, 14, 26]` (jurisdiction, item, status, primary-source check chip, source / as-of).
   Short, chip-like or link columns get narrow shares; project / item / status carry the free text and take the remaining width. Every region table of a section renders the identical colgroup, so columns align.
2. **Wrap, never truncate.** `table-fixed-pct` already sets `overflow-wrap: anywhere`; status, item and source cells keep `whitespace-normal`. No `cell-truncate` / `cell-clamp-*` (those would hide status text).
3. **Narrow screens.** `tmin-48` keeps the 48 rem floor the tables already had (`.report-table`), so below it the existing `.table-scroll` wrapper scrolls horizontally instead of crushing a column. The wrapper keeps `role="region"`, an `aria-label` and `tabIndex=0`.
4. **Redundant width hooks removed.** `w-[6rem]`, `col-label`, `col-type`, `col-text` and `min-w-[52rem]` on these two tables are dropped; under fixed layout the `<col>` widths decide, and leaving per-cell widths would contradict the shared grid.
5. **Badge.** `.sizing-step-badge` gains `padding-inline: 0.35rem`, `flex-shrink: 0`, `white-space: nowrap`, `line-height: 1`. A single digit still renders as the 1.4 rem circle (`min-width`), "4-B" becomes a padded pill, and the badge can no longer be squeezed by the title. Uses existing tokens only (`--radius-full`, `--accent`, `--fs-caption`).

## 3. Accessibility (WCAG 2.1 AA)

- Table semantics preserved: each region table keeps its `<table aria-label>` (distinct per group), `<caption class="sr-only">`, `<thead>` and `<th scope="col">` on every column header (1.3.1). `<colgroup>`/`<col>` are presentational and do not change the accessibility tree.
- Keyboard: the `.table-scroll` wrapper stays `role="region"` with a label and `tabIndex=0`, so horizontal scrolling at narrow widths is keyboard-operable (2.1.1); focus ring unchanged (`.table-scroll:focus-visible`).
- No color-only state (1.4.1): tier and primary-source status remain chips with a text label ("Tier 1", "Direct check" / "Indirect or estimated"); no new color is introduced.
- Long status text wraps instead of truncating (1.4.4 / 1.4.10): no ellipsis or clamp, so text is not lost at 200% zoom or 320 px; the table scrolls inside its own region rather than the page (reflow).
- Heading and landmark structure (h4 groups, h5 regions, labelled `section` landmarks) is untouched.
- Badge: text-only, contrast unchanged (`--accent-fg` on `--accent` / mixed accent), now not clipped.

## 4. Tests

`tests/unit/sizing-geography-render.test.ts` (new `describe`): for ko and en, every group table in 4-B and 5-B has `table-fixed-pct`, there is one `<colgroup>` per table, all colgroups of a section are byte-identical, have 5 columns and sum to 100; header cells keep `scope="col"`; the scroll wrapper and `<caption>` remain; a very long status string is rendered in full with no `cell-truncate` / `cell-clamp`. The pinned `col-label` markup assertion in the same file is updated to the new cell markup. `tests/unit/table-sizing.test.ts` (existing guard) validates that each preset exists, sums to 100 and matches the header cell count. Layout itself (x-alignment, badge clipping) is not unit-testable in a static render, hence the Preview Verification below.

## 5. Preview Verification (ADR-0070)

Rendered with a real browser against a multi-region analysis (deal `01M9CQ8PMNF9DRGS8D7AD036C7`), ko locale:

- Breakpoints: **desktop ~1600 px** and **narrow ~1024 px**, both sections (4-B pipeline tab, 5-B regulation tab). Check that Status / COD target / Source and Jurisdiction / Item / Status / Primary-source / Source columns share the same x-position across every region table, and that the badge text is fully inside the badge.
- Interaction: switch tabs (Pipeline -> Regulation) and Tab-key into a `.table-scroll` region at the narrow width and scroll horizontally with the keyboard.
- Screenshots are attached to the implementation report (not committed).

## 6. Risks and rollback

- Fixed percentages can wrap a long Source/date cell onto several lines; acceptable (wrap over truncation) and the free-text columns are the widest.
- English chip labels are longer than Korean; chips are `nowrap` below 640 px inside the scroll wrapper, so they scroll rather than overflow.
- Rollback: revert the two `<table>` class/colgroup changes, the two constants and the badge rule; no data is touched.

## 7. Amendment — S1 region allocation table (`RegionTable` in `SizingCharts.tsx`)

**Problem.** The region x segment allocation table (region, model estimate, optional external prior and difference, one column per segment, `2026 ($B)`, key adjustments) used `table-layout: auto`. A long key-adjustments cell took the width and squeezed the other columns: segment headers wrapped to two lines and the total cell "30.03 (anchor $30)" wrapped.

**Decision.** Same mechanism as section 2: `table-fixed-pct tmin-64` plus `<ColGroup widths={regionAllocationColPct(n)} />`. The segment count is dynamic, so the preset is a function in `constants.ts` and `n` is the total column count (`segments + 4`, plus 2 when the prior/difference columns are shown; the call site reuses the existing `noteColSpan + 1`). Shares: region 14% (fits the "fallback value" / "not cross-checked" chips next to the label), `2026 ($B)` 14% (fits the total cell on one line), every other numeric column (model estimate, prior, difference, segments) an equal share capped at 11%, and key adjustments takes the remainder with a 24% floor, so it is the only flexible column and wraps (`overflow-wrap: anywhere`, no truncation). With 2 segments the grid is `[14, 11, 11, 11, 14, 39]`; with more segments the numeric share shrinks toward the 24% notes floor. Counts below 4 fall back to an equal split; the existing table-sizing guard sweeps n = 1..20 and requires a sum of 100.

**Alignment and wrapping.** Numeric cells use the existing `col-num` class (right-aligned, nowrap) with `tabular-nums`; numeric headers are right-aligned with `!text-right` (the unlayered `.data-table th` left-align would otherwise win) and keep wrapping, because `col-num` on a header would force nowrap and overflow a narrow segment column. The `tfoot` shared-notes row (`colSpan`) is unchanged. `tmin-64` keeps the table at 1024px minimum, so narrow screens scroll inside the existing `.table-scroll` region (keyboard-focusable); at 1600px it fills the container with no scroll.

**Accessibility.** Unchanged semantics: `<caption>`, `<th scope="col">` for every column, `<th scope="row">` in the shared-notes row, labelled keyboard-scroll region. Chips keep their text labels (no color-only state). Long notes wrap, never truncate.

**Tests.** `tests/unit/region-table-column-grid.test.ts`: preset sums to 100 and is positive for n = 1..20; region and total shares fixed, notes at least 24%; `[14,11,11,11,14,39]` pinned for 2 segments; for 2 and 5 segments the rendered colgroup has `segments + 4` columns equal to the header cell count and sums to 100; the prior column adds two; en parity; the scroll wrapper remains and nothing is truncated.

**Preview.** Deal `01M9CQ8PMNF9DRGS8D7AD036C7`, tab "Region / segment", 1600px, DB copy on port 7760: table 1208px with no horizontal scroll, header widths 169 / 116 x 5 / 169 / 290, region chips fit inside the 169px region column, the total "14.86 (anchor $15)" stays on one line; at 1024px the region scrolls horizontally.
