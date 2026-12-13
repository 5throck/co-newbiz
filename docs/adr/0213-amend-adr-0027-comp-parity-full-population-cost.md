---
lang: ko
lang_reason: source-material
---

# ADR-0213: Amend ADR-0027 — the harmonization cost covers the full population, with a headcount per side

**Status**: Accepted
**Accepted**: 2026-12-13
**Date**: 2026-12-12
**Deciders**: Workspace owner (human decision — design approval by chat, 2026-12-12); New Business Review Lead (PM, dispatch). Drafted by backend-engineer; period-basis methodology by hr-integration-agent; record formatted by docs-writer.
**Amends**: ADR-0027 (compensation harmonization: upward-bias default). The floor decision stands; this record adds the population dimension ADR-0027 could not express.
**Design of record**: `docs/designs/2026-12-12-comp-parity-cost-direction-design.md` (spec `2026-12-12-comp-parity-cost-direction-design`, decisions D1–D9); decision record `DEC-20261212-11`
**Related**: ADR-0002 (integer minor units), ADR-0012 (audit log is append-only), ADR-0014 (deployment and rollback discipline), ADR-0163 (migration runner), ADR-0174 (comp_benchmark cohort floor raised 3 → 5), ADR-0211 (generated `schema.prisma`)
**ADR trigger**: DB schema breaking change (`comp_benchmark` rebuild, `headcount` split into two per-side columns) — `docs/adr/README.md` trigger list, DB schema breaking changes.

## Context

ADR-0027 settles **which median** sets the post-integration floor: the higher of the two, in both comparison directions, because `근로기준법` §94 (unfavorable-change-to-employment-rules restrictions) generally prevents lowering compensation post-integration regardless of direction. The record's consequences section states the verification rule that follows — both a target-higher and an acquirer-higher input case must each raise the modeled labor cost, and if only one direction rises the rule is not actually implemented.

The record stops at the median. It never says **whose population** the per-person uplift is multiplied by, and the implementation that followed read that silence as "one headcount": `comp_benchmark` carried a single `headcount` column and the cost was computed as

```
annual_cost_delta = max(0, max(target_median, acquirer_median) − acquirer_median) × headcount
```

Three consequences followed from that shape, and none of them was a bug in the code as written:

- **The classic M&A case reported zero.** With the acquirer paying more — the ordinary harmonization case, where the acquiree's under-paid employees must be raised — the expression is identically `0`, because the floor is the acquirer median and the term subtracted from it is the same acquirer median. The real incremental cost is `(acquirer − target) × acquiree headcount`, and no arithmetic inside the old shape could produce it.
- **ADR-0027's verification rule was unsatisfiable.** `delta = max(0, floor − acquirer) × headcount` is `0` for every acquirer-higher input, so half of the input space could never pass the rule. No test written inside that shape could have caught the defect: the shape was the defect.
- **The single scalar could not say whose employees it counted.** `× headcount` silently assumed the acquirer's side (the side the term multiplies), while the population whose cost actually rises is the lower-paid one.

A fourth, independent defect sat on the same surface: the stored medians are **annual salary** (`연봉`, KRW/yr) — the code, tests and seed fixtures were always annual-scale — while the entry screen labelled them `KRW/mo` and its placeholders were monthly-scale. A person reading a monthly label and entering a monthly figure understates `annual_cost_delta` 12×.

## Decision

1. **The floor decision stands, unchanged.** Floor = `max(target_median, acquirer_median)` per job family/grade, in both comparison directions, per ADR-0027 and `근로기준법` §94. `gap_pct` stays a signed informational metric (positive = the acquirer pays more) and never feeds the cost line.
2. **The cost covers the full population of both sides, each with its own headcount:**

   ```
   annual_cost_delta = (floor − acquirer_median) × acquirer_headcount
                     + (floor − target_median)  × target_headcount
   ```

   Both terms are non-negative by construction of the floor, so no clamp is needed — the old clamp existed only to mask the wrong-side multiplication. Because `floor` is one of the two medians, exactly one of the two terms is non-zero and the formula reduces to `(floor − min) × headcount of the lower-paid side`.
3. **The harmonized run-rate follows the same floor:** `harmonizedAnnualLaborCost = floor × (acquirer_headcount + target_headcount)`.
4. **ADR-0027's verification rule becomes expressible:** in an acquirer-higher case the modeled cost rises by `(acquirer − target) × target_headcount`, in a target-higher case by `(target − acquirer) × acquirer_headcount` — both strictly positive whenever the medians differ and both populations are modelled.
5. **The acquiree-only reading is a documented special case, not the default.** `acquirer_headcount = 0` collapses the formula to `(acquirer − target) × target_headcount` — "the uplift to bring target employees to the acquirer median". It is the intent the original ticket description supported, it is the interpretation the legacy backfill uses, and it is the only form in which a single headcount is meaningful. New entries always carry both sides.
6. **Schema consequence (migration `0207`).** `comp_benchmark` is rebuilt with `acquirer_headcount` and `target_headcount` in place of `headcount`:
   - each is `= 0 OR >= 5`. The `= 0` branch exists solely for legacy backfilled rows: `0` means "this side is not modelled", not "a suppressed small cell". The per-side floor is the faithful extension of `policies/group/neb-policy.md` §2.6 (minimum cohort of 5) — each side's population is itself a reported aggregate and must independently satisfy k ≥ 5 — and is enforced by the schema CHECK, with a combined `acquirer_headcount + target_headcount >= 5` CHECK rejecting a row that claims a cost line with no population.
   - the POST route is stricter than the schema: both headcounts are required and each must be ≥ 5, and a request still carrying the legacy `headcount` field is refused with `400 invalid_request` naming the replacement fields, never silently aliased.
   - a row with either side `0` is the legacy single-side row and is marked as such on read (`legacy_row`), so it is never read as a normal entry; re-entry is by a fresh row (append-only), not an update.
   - `headcount` leaves the comp-parity read shape. This is a deliberate break: a client that read the old field breaks at the read rather than silently costing half the population.
   - `v_comp_anonymized` is recreated exposing both headcounts and still no median columns; the audit action is unchanged (`comp_benchmark.recorded`).
   - the migration is `@reversible: conditional`; its rollback window closes as soon as any row models an acquirer population, after which rollback is a pre-deploy backup restore (ADR-0014).
7. **Direction constraint (`근로기준법` §94).** The direction of the comparison never decides whether cost is incurred; it decides only which side carries it. Neither direction may lower the modeled cost, so a computed cost of `0` on a two-sided row would indicate a modeling error, not a favorable finding. `checklists/brownfield-feasibility-checklist.yaml` bf-05 states the same rule for the deliverable: never modelled as a savings line.
8. **Period basis.** Stored medians are annual salary (`연봉`, KRW/yr). `annual_cost_delta` and `harmonizedAnnualLaborCost` are annual figures only because their inputs are annual; a monthly-sourced median understates the harmonization cost 12×. The unit-bearing UI keys carry the annual basis, the median placeholders are annual-scale, and the skill's step 1 states the basis.

## Consequences

- **ADR-0027 is amended, never edited.** The floor rule and the §94 direction constraint are restated here, not replaced; for the population question this record governs.
- **Single-release co-deployment is required.** The migration drops `headcount`, so old code against the new table fails both reads and writes. Migration `0207` and every reader ship in one release (ADR-0014 discipline); the release engineer's pre-hook row count records how many rows get reinterpreted.
- **Legacy rows move in both directions, and both movements are stated.** A backfilled row reads its old `headcount` as the acquiree side with `acquirer_headcount = 0`. An acquirer-higher legacy row therefore **gains** the cost it never showed (`0` → `(acquirer − target) × headcount`); a target-higher legacy row **loses** the cost it stored (`(target − acquirer) × headcount` → `0`, e.g. 84,000,000 → 0), because the acquiree already sits at the floor. Both classes are flagged for re-entry, and a legacy row whose recomputed cost is `0` renders an em dash rather than a number, so a zero is never mistaken for a computed result.
- **Downstream integration-cost estimates move with the formula.** `org-readiness-assessment`'s integration-cost input now receives the full-population figure; any estimate produced from the old single-headcount shape understated the acquiree-side raise to `0` whenever the acquirer paid more.
- **Skill amendment.** `compensation-harmonization-analysis` moves to 1.1.0: step 1 gains the per-side k ≥ 5 statement and the annual-basis sentence, step 3's verification requires both populations modelled and any legacy row re-entered first, step 4 states the population-explicit computation with the acquiree-only row named as the special case, and the output format names the per-side uplift columns. Step 5 ("never present as savings") is unchanged.
- **Residual risk accepted.** No numeric guard exists against a monthly figure entered as a median; the label and placeholder now state the annual basis, and a validation rule would be a separate decision. Whether a production re-entry campaign precedes the release is a deploy-time call on the pre-hook count, not a gate of this record.

## Alternatives rejected

- **Keep the single-headcount shape and clamp at zero.** Rejects the §94 direction: the clamp hid the wrong-side multiplication and left the acquirer-higher case at `0` permanently.
- **Make the acquiree-only reading the default.** It is the special case `acquirer_headcount = 0`; it is correct only when the acquirer population contributes nothing to the floor cost, which is not the general case — the acquirer's own below-floor population rises to the floor too.
- **Store one combined headcount for both sides.** Loses which side is paying, makes the acquiree-only reading unexpressible, and re-creates the ambiguity this record removes.

## Acceptance record

This record is **Accepted** (2026-12-13). The user approved the design of record — decisions D1–D9, including D6 "new ADR-0213 amending ADR-0027 (not an edit, not a supersession)" — by chat on **2026-12-12**, recorded as `DEC-20261212-11`. Per design §13 item 2, the Proposed → Accepted flip for this ADR is taken from that same approval and requires no further human decision; the flip is record-keeping only.

The flip itself was recorded on **2026-12-13**, in the docs-only follow-up PR, one day after that approval — the record was drafted as Proposed so the approval it rests on could be cited from a written record rather than asserted, and no decision was taken in the interval that would change it. What is dated 2026-12-12 is the approval; what is dated 2026-12-13 is the bookkeeping.

The functional half of the design landed as **PR #1132** (migration `0207`, `lib/comp-harmonization.ts` 2.0.0, the route and UI, both locale catalogs, the tests of design §9). This record, its `docs/adr/README.md` row, the `compensation-harmonization-analysis` 1.1.0 change and the spec-registry `implemented` flip land in the docs-only follow-up PR (design §11).

## Decision log

- 2026-12-12: Design approved by the user by chat (D1–D9); D6 selects a new amending ADR over an edit of ADR-0027.
- 2026-12-13: Record drafted in the docs-only follow-up PR, after the functional PR #1132 passed review and CI; status Proposed pending the acceptance flip described above.
- 2026-12-13: Proposed → Accepted flip recorded (record-keeping, no new human decision): the approval it rests on is the user's chat approval of design D6 of 2026-12-12, `DEC-20261212-11`.
