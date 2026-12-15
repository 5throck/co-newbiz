---
title: "S1 region allocation table — consolidate repeated 주요 조정 clauses into shared 비고 notes"
status: implemented
lang: ko
lang_reason: source-material
date: 2026-12-15
last_updated: 2026-12-15
owner: frontend-engineer
related: app/web-next/components/stages/market/SizingCharts.tsx, app/web-next/lib/region-adjustment-display.ts, app/web-next/lib/region-prior.ts, tests/unit/region-adjustment-display.test.ts, docs/architecture/ui-spec.md, docs/designs/2026-12-14-s1-geographic-splits-design.md
spec: 2026-12-15-s1-region-adjustment-notes-display-design
---

# S1 region allocation table — shared 비고 notes

## Problem

In the S1 market report region allocation table (e.g. deal `01M8DQ427PPDMYW25YFYEEB3N2/s1`), every row's `주요 조정` (Key adjustments) cell repeats the same common clauses from `composeRegionNote` — the ungrounded-anchor statement, `웹 발췌 맥락 기반 LLM 추정`, the anchor baseline sentence, the repeated missing-reason tail, and `검증 전`. Only the weight and (for `north_america`) the row-specific model sentence differ. Repeating the boilerplate in every row makes the table noisy and hard to scan.

## Decision

- Add a pure presentation helper `app/web-next/lib/region-adjustment-display.ts` exporting `consolidateRegionAdjustments(regions)`. It tokenizes each stored `adjustment` on the clause separators ` — ` and ` · ` while keeping each fragment's original separator, and treats a fragment as common when it appears in at least two rows and at least half of the rows (a bare `>= 2` rule would hoist a row-specific weight value that happens to coincide between two regions, e.g. `가중치 19.00%`). Common fragments move to one de-duplicated shared note in first-appearance order; row-specific fragments stay per row, rejoined with their original separators so model sentences containing ` — ` remain intact. Identical legacy rows produce empty row-specific cells and one shared note. When no fragment is common, stored strings are returned unchanged and no shared note is emitted. Missing/empty adjustments are safe.
- `RegionTable` in `app/web-next/components/stages/market/SizingCharts.tsx` renders the helper's row-specific text in the `주요 조정` cell (falling back to `—`) and, only when a shared note exists, renders a semantic `<tfoot>` row with `<th scope="row">{t("regionNotes")}</th>` and a `colSpan` matching the table columns, marked `data-testid="region-adjustment-shared-notes"`. Existing `table-scroll` wrapper, keyboard accessibility, and muted caption styling are kept; `[overflow-wrap:anywhere]` handles 390px wrapping.
- Locale key `stages.s1.sizingCharts.regionNotes` added to both catalogs: ko `비고`, en `Notes`. No pipeline, `composeRegionNote`, payload schema, or backend change.

## Verification

- `tests/unit/region-adjustment-display.test.ts`: real 6-region stored payload (common clauses consolidated once; each row keeps its own weight; `north_america` keeps its model sentence; coinciding `19.00%` weights stay in their rows), row-specific sentence containing ` — ` kept intact, all-identical legacy rows, non-repeated adjustments unchanged, missing/empty handling, order/de-dupe, plus source wiring for `tfoot`/`regionNotes` and locale labels.
- `tests/unit/s1-region-note.test.ts`: updated rendering-surface note (helper consolidation, `regionNotes` keys); `composeRegionNote` assertions unchanged.
- Targeted unit suites, `bun run lint:i18n`, `bun scripts/co-newbiz/design-lint.ts`, `typecheck:web`, and Biome on changed files.
