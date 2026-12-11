---
title: Region degeneracy detection — flag silent fallback and copy-identical region trajectories in S1 step 4 instead of presenting them as real estimates
status: draft
date: 2026-12-11
owner: quant-methodologist (design), backend-engineer (implementation — pipeline/schema/tests), frontend-engineer (implementation — UI flags/locale), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/market-sizing.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/components/stages/market/SizingCharts.tsx, app/web-next/components/stages/market/SizingScenarioCharts.tsx, docs/designs/2026-12-11-anchor-source-dedup-design.md, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md
spec: 2026-12-11-region-degeneracy-detection-design
---

# Design — Region Degeneracy Detection in Step 4

Korean appears only as UI strings in backticks. All prose is English. Code
paths are relative to `app/web-next/` unless stated.

Line numbers for `lib/market-sizing-pipeline.ts` are as read on 2026-12-11;
another approved task (anchor-source dedup, implementation in flight) is
editing the same file, so the implementer anchors on code shapes, not line
numbers.

## Problem (conclusion first)

The 권역별 점유율 추이 table on the S1 screen (`components/stages/market/`
`SizingScenarioCharts.tsx`, `yearlyShareMatrix` lines 73–83 via `regionTotal`
in `lib/market-sizing.ts` lines 312–322) showed three regions —
`apac_ex_china`, `mea`, `latam_row` — with identical share values across
**all five years**. This cannot be coincidence: `regionTotal` compounds
`baseline2026[region][seg] × (1 + cagr)^yearIndex`, so identical
trajectories require identical 2026 baselines **and** identical CAGRs for
every segment. Two silent mechanisms produce exactly that:

1. **Fallback identical-isation.** In step 4 of
   `lib/market-sizing-pipeline.ts` (cell build loop, lines 1215–1225), a
   baseline cell missing from the LLM answer receives the uniform fallback
   `anchorTotal / (REGIONS.length * segs.length) * scale` (line 1221) and a
   missing CAGR cell receives `0.05` (line 1223). Every region the LLM
   omits wholesale therefore ends up numerically identical to every other
   omitted region. `bandFor`'s own fallback (`?? 0.05`,
   `lib/market-sizing.ts` line 300) repeats the same value at render time.
2. **LLM degenerate output.** The step-4 LLM call (lines 1188–1194) may
   return copy-identical baseline/CAGR rows for minor regions it lacks
   knowledge about. `assertUsableBaseline` (line 1239) fails only on an
   all-zero total; partial degeneracy passes.

In both cases nothing downstream records or displays that the values are
fallback or duplicated. The reviewer sees plausible-looking numbers and has
no way to tell a real regional estimate from an artifact — the defect the
user reported. (The displayed 2026 share of 13.3% is not the 16.7% a pure
uniform fallback would produce, so this instance is mechanism 2 or a mix;
the design covers both.)

## Decision

**Detect degeneracy at build time in step 4, store provenance on the
matrix, and surface it honestly — never repair it.** Four moves, all
additive:

1. **Origin tracking** while building each region's cells: record whether
   the uniform-baseline or 0.05-CAGR fallback fired for any cell of that
   region.
2. **Degeneracy grouping** after the final anchor reconciliation: group
   regions whose full baseline+CAGR signatures are exactly identical; a
   group of ≥2 is degenerate.
3. **Provenance fields** (optional) on `SizingMatrix` region entries, plus
   honest surfacing in the step-4 summary, `pendingInputs`, and the UI.
4. **No repair**: fallback values, the guard, and all prompts are
   unchanged; distributing values to break the tie is explicitly forbidden.

## Detection 1 — origin tracking (in the cell loop)

Inside the existing per-region/per-segment loop (lines 1217–1225), before
the fallback defaults are applied, record per region whether either fallback
fired:

- baseline cell: `llmBaseline[r.code]?.[seg.code] === undefined` → the
  uniform fallback at line 1221 fired;
- CAGR cell: `llmCagr[r.code]?.[seg.code] === undefined` → the 0.05
  fallback at line 1223 fired.

A region's `valueOrigin` is `"llm"` only when **every** cell of that region
came from the LLM answer; any fallback cell flips it to `"fallback"`.
Conservative by design — a partially-estimated region must not present
itself as fully estimated.

Note the two flags are orthogonal to the grouping below: mechanism 1
(omitted region) always yields `valueOrigin: "fallback"` **and** a
degenerate tie with every other omitted region; mechanism 2 (LLM copying
values) can produce a degenerate tie while `valueOrigin` is still `"llm"`.
Both fields are needed; neither implies the other.

## Detection 2 — degeneracy grouping (post-reconciliation, pure helper)

After the final anchor reconciliation (lines 1226–1235) — i.e. on the exact
stored values the UI later consumes — compute each region's signature:

```
signature(r) = [baseline2026[r][seg] for seg in segment order]
             ⊕ [cagrBase[r][seg]     for seg in segment order]
```

compared by exact equality on the stored numbers (baselines are already
rounded to 3 decimals at line 1222/1232; CAGRs are the parsed values as
stored — identical JSON literals parse to identical doubles, so equality is
exact). Regions sharing one signature form a group; a group of ≥2 is
degenerate and every member stores `degenerateWith` = the other members'
codes.

The grouping is a **pure exported helper** in `lib/market-sizing.ts` (next
to `regionTotal` / `bandFor` in the shared-helpers section, ~line 259) —
deterministic input→output (ADR-0005 reproducibility discipline), callable
from the pipeline and directly unit-testable without pipeline scaffolding.

Grouping runs **unconditionally**, including the offline skeleton path
(`cagrJson === null`): there every region is uniform-fallback + 0.05, so all
six land in one degenerate group with `valueOrigin: "fallback"`. That is
the honest reading — the skeleton path already carries `synthesized` and a
confidence cap, and the marker adds no new special-casing.

## Provenance fields on the region entries

`lib/market-sizing.ts`, `MatrixRegion` interface (lines 86–93) gains two
optional fields:

```ts
export interface MatrixRegion {
  code: string;
  label: string;
  weight: number;
  mix: Record<string, number>;
  adjustment: string;
  /** any cell of this region filled by the uniform fallback (baseline) or the 0.05 fallback (CAGR) */
  valueOrigin?: "llm" | "fallback";
  /** codes of other regions with an exactly identical baseline+CAGR signature */
  degenerateWith?: string[];
}
```

Optional ⇒ saved matrices without the fields pass
`isCompleteSizingMatrix` (which checks required fields only) and render
exactly as before; the fields take effect on the **next re-analysis**, the
same consistency rule as the anchor-source dedup design (2026-12-11).

## Honest surfacing

- **Step-4 summary** (`lib/market-sizing-pipeline.ts`, s4 assembly at
  lines 1249–1259): when ≥1 degenerate group exists, append to the stored
  summary, e.g. `권역 3개 동일 값(퇴화): apac_ex_china, mea, latam_row — 검증 필요`
  (exact copy decided at implementation). When a region's origin is
  `"fallback"`, the existing "LLM 추정 — 검증 전" tone is not enough: the
  same appended note covers it by naming the degenerate codes, and
  fallback-only regions (no tie) get the marker too via the same
  `valueOrigin` read — a fallback cell is not an LLM estimate and must not
  smell like one.
- **`pendingInputs`** of step 4 gains a matching item, e.g.
  `퇴화 권역 실제 수치 입력(apac_ex_china, mea, latam_row)` — the existing
  manual curation path is the exit, so the request for real values must
  appear where pending inputs are worked.
- **UI**: affected rows in `RegionTable` (`components/stages/market/`
  `SizingCharts.tsx` line 192, rendered via `SizingMarketTabs.tsx`
  line 261) and the share-trend view (`SizingScenarioCharts.tsx`,
  `yearlyShareMatrix` / `YearlyShareAreaChart`) show a **small muted flag**
  next to the region label. Intent: visible enough that a reviewer cannot
  mistake the row for real data, quiet enough not to occlude the numbers or
  read as an error state — a muted badge/hint, not red. Reads
  `r.valueOrigin` / `r.degenerateWith` with optional chaining; fields
  absent → no flag. New strings go through the locale files
  `locales/ko.json` + `locales/en.json` under the existing `stages.s1.*`
  namespaces (next-intl `useTranslations`), both languages added together;
  exact copy decided at implementation.

## Explicitly forbidden

**Distributing values artificially to break the tie.** No jitter, no
spread, no re-weighting, no invented differentiation between the degenerate
regions — that is fabricated precision, the exact defect class this
pipeline forbids. The degeneracy stays visible — in the stored summary, the
pending input, and the UI flag — until a person supplies real values
through the existing manual curation path. The honest state is "these three
regions are one unknown, labelled as such"; it is not "three plausible
numbers nobody verified".

## Explicitly unchanged

- The fallback values themselves (uniform-baseline formula at line 1221,
  the 0.05 CAGR fallback at line 1223, `bandFor`'s `?? 0.05` at
  `market-sizing.ts` line 300).
- `assertUsableBaseline` (line 1239) — its all-zero gate stays; degeneracy
  detection is additive, not a second guard on the same condition.
- The anchor-source dedup design (2026-12-11) and its implementation.
- The step-3 rationale-grounding amendment (2026-12-11) in
  `docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md`.
- All LLM prompts — step 4 still asks for all 6 regions × all segments;
  this design detects and labels what comes back, it does not re-ask.
- No new LLM call, no new web query, no database schema change.

## Scope

Takes effect on the **next re-analysis**. Recorded completed analyses keep
their stored matrices unchanged; old matrices (fields absent) render with
no flag and no behavior change. Legacy matrices never gain the fields
retroactively — a matrix shows the flag only if its own run detected
degeneracy.

## Test plan

Extend `tests/unit/market-sizing-web-grounding.test.ts` (drives the
pipeline lib-level with the stubbed LLM JSON seam). Four required cases:

1. **Fallback-origin flag**: stub the step-4 seam to omit one region
   entirely — the omitted region's stored `MatrixRegion` has
   `valueOrigin: "fallback"`; every fully-answered region has `"llm"`.
2. **Degenerate-LLM-output grouping**: stub the seam to return
   copy-identical baseline+CAGR rows for two (then three) regions while the
   others stay distinct — all members store `degenerateWith` listing the
   other codes; **negative control**: distinct regions have `degenerateWith`
   undefined and are unaffected. Include a mixed-origin case (one member
   omitted → fallback, the others LLM-copied) to prove grouping is
   origin-blind.
3. **Summary / pendingInputs assertions**: a degenerate stub run's stored
   step-4 summary contains the marker text and its `pendingInputs` contains
   the real-values item; a clean stub run contains neither. Skeleton path
   (`cagrJson === null`): summary carries the marker and all regions read
   `valueOrigin: "fallback"`.
4. **Backward compat**: feed a stored matrix without the new fields through
   `isCompleteSizingMatrix` and the UI helpers (`yearlyShareMatrix`,
   `RegionTable` render path) — passes, renders, no flag, no crash.

## Implementation split

- **backend-engineer row**: origin tracking + grouping helper + step-4
  summary/pendingInputs wiring, `MatrixRegion` schema fields, all four
  tests (pipeline + schema + unit).
- **frontend-engineer row**: `RegionTable` / share-trend muted flag render,
  `locales/ko.json` + `locales/en.json` strings — serial, after the backend
  row lands (it consumes the stored fields).

## Risks and limits

- **Signature equality is exact.** Near-identical regions (rounding jitter
  of ±0.001-scale differences from the reconciliation) will **not** group.
  This is deliberate: only exact ties are flagged, because a
  near-miss flag fires on real data (two small regions legitimately sharing
  rounded values) and trains reviewers to ignore the flag. The residual —
  a near-degenerate LLM copy that survives as "distinct" — is accepted;
  the honest labelling principle (flag what is provably an artifact, stay
  silent otherwise) caps false positives over recall.
- The flag reports **that** regions are degenerate, not **why**: origin
  distinguishes fallback vs LLM-copied, but an LLM copy that is also the
  model's genuine belief cannot be separated from one it invented. That
  residual belongs to the pending input (a person supplies real values),
  not to more detection logic.
- `degenerateWith` is stored per run; two runs of the same industry can
  legitimately flag different groupings (the LLM may copy different
  regions each time). Run-level provenance, not a stable industry fact —
  consistent with ADR-0005 run attribution discipline.
