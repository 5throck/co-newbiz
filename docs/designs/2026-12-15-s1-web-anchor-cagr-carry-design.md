---
title: "S1 web anchor CAGR carry — keep a stated CAGR through anchor extraction so non-2026 web candidates can be projected to the 2026 anchor"
status: draft (implemented in working tree 2026-12-15; promote in the registry after merge)
spec: 2026-12-15-s1-web-anchor-cagr-carry
date: 2026-12-15
last_updated: 2026-12-15
related: docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/designs/2026-12-15-s1-search-source-acquisition-design.md, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-pinning.ts, tests/unit/s1-web-anchor-cagr-carry.test.ts
---

# S1 web anchor CAGR carry

- **Scope**: Backend-only, no UI: Accessibility and Preview Verification exempt. No schema change, no new API, no new failure code, no migration.
- **Design Gate**: small defect fix inside an existing pipeline stage (no new table, endpoint, or architecture); this note is the registered design record.

## 1. Problem

S1 anchor runs end in `all_ineligible` (-> `data_source_required`) even when a fetched page plainly states a size, a base year and a CAGR, for example "valued at USD 21.40 billion in 2025 and USD 22.35 billion in 2026, advancing at a 4.6% CAGR (2026-2035)". `selectPrimarySource` skips any candidate whose year is not 2026 and that has no CAGR of its own (`reverse_projection_impossible`, `market-pinning.ts` H-P2 via `resolveAnchor2026`).

## 2. Root cause (verified)

The initial diagnosis was that the anchor extraction passes `numericFields ["size_b","year"]` and therefore never keeps `values.cagr`. Verification showed the carry path already exists: `anchorStructured` sets `optionalNumeric: ["cagr"]` (`market-sizing-pipeline.ts`, anchor block) and `validateExcerptItemsDetailed` keeps an in-bounds optional value. The pool-candidate builder already maps `it.values.cagr` to `candidate.cagr`. The actual defects are narrower:

1. **Percent notation is silently discarded.** The prompt asks for a fraction, but models copy the source's "4.6% CAGR" as `4.6`. `EXCERPT_VALUE_BOUNDS.cagr` is `{0.001, 0.99}` (a fraction), so `4.6` fails the bound and the optional field is dropped with no rejection record. The candidate then has year 2025 and no CAGR -> `reverse_projection_impossible`.
2. **The instruction does not steer toward the useful value.** It never says to prefer an explicitly stated 2026 value (which needs no CAGR at all), nor to always include the CAGR when the source states one.

## 3. Change

All in `app/web-next/lib/market-sizing-pipeline.ts`:

- New exported pure helper `cagrAsFraction(v)`: a finite number in (0.99, 99] is a percent and is rescaled (4.6 -> 0.046, rounded to 4 decimals of percent); every other value is returned unchanged so the existing bounds check applies. The fraction upper bound (0.99) makes the (0.99, 99] range unambiguous.
- The optional-numeric loop in `validateExcerptItemsDetailed` applies `cagrAsFraction` to the `cagr` field only. `numericFields` is unchanged (`["size_b","year"]`): adding `cagr` there would reject every item lacking a CAGR, which is wrong.
- `anchorExtraInstruction` now (a) states the CAGR unit with an example (4.6% -> 0.046), (b) tells the model to extract an explicitly stated 2026 value as `size_b` with `year=2026` and not substitute another year, and (c) tells it to always include `cagr` when the source states one.

## 4. Semantics (explicit)

- Item has no `cagr`: accepted (optional field).
- Item has an out-of-bounds `cagr` (for example 150, 0, negative): the CAGR is dropped, the item is kept. This is the existing optional-field behavior and is deliberately unchanged.
- Snippet path: a carried `cagr` must still appear in the snippet (`numericValueInText` already tries both the fraction and the percent forms). A `cagr` not present in the snippet rejects the whole item (`number_not_in_source`) - existing anti-fabrication rule, unchanged.
- Full-text path: the quote is verified, but a `cagr` is not separately token-checked against the text. Unchanged here; see Risks.

## 5. Tests

`tests/unit/s1-web-anchor-cagr-carry.test.ts`: (a) in-bounds fractional cagr kept, plus percent form rescaled and still grounded; (b) item without cagr accepted; (c) out-of-bounds cagr dropped while the item survives, plus an ungrounded cagr still rejects the item; (d) a 2025 candidate built from an extracted item passes `selectPrimarySource` and projects to 2026 (21.4 x 1.046), while the same candidate without cagr still yields `reverse_projection_impossible`; a stated 2026 value resolves as `same_year`; `cagrAsFraction` boundaries.

## 6. Risks

- A genuine sub-1% CAGR written as a bare fraction-looking number (for example `0.5` meaning 0.5%) is read as 50%. Sub-1% market CAGRs are rare, the snippet path still requires the token in the text, and the prompt now gives an explicit fraction example.
- Full-text path does not verify the `cagr` token against the fetched text, so a fabricated CAGR could drive a back-projection. Pre-existing; a follow-up can drop (not reject) an unverified cagr there.
- The reference-snowballing lineage items (`recordResolved`) build `values` from the original's size/year only and carry no CAGR; those candidates keep the old behavior. Out of scope.
- Rollback: revert the helper, the one-line loop change, and the instruction text; no data or schema is touched.
