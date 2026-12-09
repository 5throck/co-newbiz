---
lang: en
date: 2026-12-09
status: implemented
owner: hr-integration-agent (domain rule), backend-engineer (route), automation-engineer (fix + tests), pm (dispatch)
related: docs/adr/0027-compensation-harmonization-upward-bias-default.md, skills/compensation-harmonization-analysis/SKILL.md, checklists/brownfield-feasibility-checklist.yaml, T-20261209-002
spec: 2026-12-09-comp-parity-upward-bias-floor-design
---

# Design — Comp-Parity Harmonization Cost: ADR-0027 Upward-Bias Floor

## Problem

`POST /api/projects/[id]/comp-parity` wrote the comp-benchmark row's annual cost
delta as `(acquirerMedian − targetMedian) × headcount`
(`app/web-next/app/api/projects/[id]/comp-parity/route.ts`, pre-change line 58).
The sign is wrong for the question the field answers. When the acquirer pays
**more**, the cost of harmonization is the uplift that brings target employees to
the acquirer median — a positive number. As written, a higher-paying **target**
made the modeled cost negative, and an acquirer-higher comparison reported a
negative delta inside a field whose name and consumer treat it as a cost.

That is the exact failure ADR-0027 forbids: Korean labor law
(Korean Labor Standards Act §94, unfavorable-change-to-employment-rules
restrictions) prevents
lowering compensation after integration regardless of direction, so the
post-integration floor for each job family/grade is **whichever side is higher**,
and harmonization can never be modeled as a saving.

## Evidence

- ADR-0027 Decision: "whichever side is higher sets the post-integration floor for
  that job family/grade, in both directions of comparison."
- ADR-0027 Consequences: "both a target-higher and an acquirer-higher input case"
  must be verified; if only one direction rises, the logic is "just an average
  with extra steps".
- `skills/compensation-harmonization-analysis` step 5: "a scenario where
  harmonization nets to a cost decrease indicates a modeling error".
- Live surface: `comp_benchmark.annual_cost_delta` (migration 0143,
  `INTEGER NOT NULL`), read by `GET /api/projects/[id]/comp-parity` and the
  S8/S12 comp-parity page.

Two more defects surfaced while making the route's arithmetic testable:

1. The writer's `INSERT` listed a `created_at` column that `comp_benchmark` does
   not have (migration 0143 schema: `id, project_id, job_family, grade,
   headcount, target_median, acquirer_median, gap_pct, annual_cost_delta,
   evidence_ref`). Every POST failed at SQLite with
   `table comp_benchmark has no column named created_at`, so no route test had
   ever exercised the writer.
2. The route accepted `headcount ≥ 3` while the schema CHECK enforces `≥ 5`
   (migration 0143 / ADR-0174, k-anonymity floor raised 3 → 5). A 3- or 4-person
   row passed validation and then raised a 500.
3. `gap_pct` was stored as a fraction (`0.0897`) while the page renders it with a
   literal `%` and an amber threshold of `10`, so the displayed gap was 100× too
   small and the threshold could never fire.

## Decision

**Floor rule (ADR-0027).** Per job family/grade the post-integration annual
labor cost is `max(targetMedian, acquirerMedian) × headcount`.

**Cost line.** The recorded delta is the annual uplift over the acquirer's
current run-rate at that floor, clamped at zero:

```
annual_cost_delta = max(0, max(targetMedian, acquirerMedian) − acquirerMedian) × headcount
```

The acquirer-higher direction therefore yields `0`, never a negative number, and
the target-higher direction yields the positive uplift.

**Two different questions, documented at the surface.** `gap_pct` stays a signed
comparison metric (percentage points, positive = acquirer pays more); it is never
an input to the cost line. The two are computed by separate, named functions in
`app/web-next/lib/comp-harmonization.ts`:

| Function | Question | Direction handling |
|---|---|---|
| `harmonizationFloor` | Which side sets the floor? | `max()` in both directions |
| `harmonizedAnnualLaborCost` | Modeled cost at the floor | floor × headcount |
| `harmonizationAnnualCostDelta` | Incremental cost above the acquirer run-rate | clamped ≥ 0 |
| `compMedianGapPct` | Signed median comparison (pp) | comparison only |

**Adjacent defects folded into the same change** (same route, same row contract):
the `created_at` column is dropped from the `INSERT`; the headcount validator
moves to the schema's `k ≥ 5`; `gap_pct` is written in percentage points.

## Verification

Two-direction sign test, at both layers:

- `tests/unit/comp-harmonization.test.ts` (pure functions) — target-higher
  (85M vs 78M, 12 heads) → 84M cost; acquirer-higher (70M vs 78M, 6 heads) → 0,
  never the old −48M; equal medians → 0; monotone in the target median; in both
  directions the harmonized cost is ≥ each side's current run-rate and strictly
  above the naive-average model (the property ADR-0027's consequence sentence
  demands); `gap_pct` in percentage points.
- `tests/unit/s9-depth-routes.test.ts` — the live POST route over scratch SQLite
  for both directions, asserting 201, the exact deltas, `gap_pct`, and that
  every stored `annual_cost_delta ≥ 0`.

## Risks and limits

- `headcount` is a single column, so the model counts one population per row; a
  two-population harmonization (raise target staff *and* acquirer staff when both
  sides' medians differ across overlapping grades) stays out of scope and would
  need a per-side headcount column.
- Existing rows written by the old formula keep their stored (possibly negative)
  values; this change corrects the writer, not the history. Demo seed rows follow
  the seed's own `(target − acquirer) × headcount` convention and are
  target-higher only, so they read as positive costs under the floor rule.
