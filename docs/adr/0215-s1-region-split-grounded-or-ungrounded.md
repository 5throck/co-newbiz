---
lang: en
---

# ADR-0215: The region split is grounded on the anchor's own evidence, or it is declared ungrounded

- Status: Accepted (2026-12-14, acceptance recorded from the user's chat approval of the design's four open questions — see the Acceptance record); implementation complete in PR #1158
- Date: 2026-12-14
- Deciders: workspace owner (human decision, chat approval of the region-prior design, 2026-12-14); New Business Review Lead (PM, ADR approval)
- Reviewers: quant-methodologist (method and design); platform-lead (technical review); backend-engineer, frontend-engineer (implementation); risk-officer (numeric and QA review)
- Design of record: `docs/designs/2026-12-14-region-share-benchmark-prior-design.md` (spec `2026-12-14-region-share-benchmark-prior-design`); decision records `DEC-20261214-04` (the uniform-fallback removal this prior depends on) and `DEC-20261214-05` (the eight rulings the implementation made beyond the design)
- Related: ADR-0005 (run versioning), ADR-0012 (audit log append-only), ADR-0016 (RAG grading and the data-confidence cap), ADR-0092 (S1 market-sizing schema), ADR-0131 (rerun protects the prior version), ADR-0211 (generated `schema.prisma`), ADR-0212 (S1 consistency — the single source of the share structure, the pre-save gate and the correction path this prior feeds)
- ADR trigger: methodology change on how an S1 input is sourced, and a RAG rule/threshold change — the prior moves the allocation section's grade ceiling and adds the `ungrounded` label

## Context

Step 3 of the S1 pipeline produces the region weights and segment mixes every baseline cell is derived from (ADR-0212). Until 2026-12-14 those weights had no external input at all: the external material in the prompt was context only, and the sole value input was the model's industry knowledge. Step 2, by contrast, was already cross-checking named sources to build the anchor total — and any regional split those sources published was discarded, so one analysis estimated the total from evidence and then re-guessed where that total sits.

Recovering that evidence is not a matter of plumbing it back in. Four traps shape this record: (a) averaging sources with different scopes, periods and definitions manufactures precision and the impression that they agree; (b) a uniform fallback (100 / 6) is arithmetic, not an estimate, and an unusable run is better stopped than filled; (c) a prior invented from nothing cannot be told apart from a cited one unless the absence itself is stored; (d) a matrix stored before the rule must not be relabelled as though the rule had evaluated it — nor may an absent field be read as "evaluated and found none".

Two concrete states motivated the change. The user's S1 report showed six region weights of `16.67 × 4, 16.66 × 2` and a byte-identical segment mix in every region: that is 100 ÷ 6, produced by a fallback in step 3, displayed under a label that says "LLM-estimated weights". The second is the inverse: a source that states "North America 31 %, China 24 %" contributes its total to the anchor and nothing else, so the pipeline knew the geography and threw it away.

## Decision

1. **The prior's carrier is the anchor's own evidence pool.** A source that contributes to the anchor may also contribute the regional split it published: `AnchorSource` gains optional fields (`sourceType`, `year`, `regionSplit`, `regionSplitBasis`, `regionSplitMap`, `regionSplitCheck`) filled by the same extraction call the anchor already makes. No new search query, no second LLM call, no second dataset, no industry-profile field. A profile value would be a second dataset the anchor sources never acknowledged, and when the two disagree nobody can say which one is the prior.
2. **Eligibility is a hard exclusion, never a ranking penalty.** A candidate is removed outright when it fails any of six conditions: revenue basis; six-region coverage with a recorded label mapping; period distance at most two years; membership in the step-2 evidence pool; self-consistency (the split sums to its own total within tolerance, no partial universe); definitional distance of at most 50 % from the anchor total. Ranking an ineligible source lower would promote it to rank 1 the moment the good ones are filtered away.
3. **The admissible set is ordered lexicographically by five stored keys** — R1 membership in the anchor's consensus tier, R2 period distance, R3 definitional distance, R4 publication tier, R5 identity (web before LLM, then pool order, then label) — and the descent takes the first qualifying source and stops. R5 makes every tie deterministic.
4. **One source, never a blend.** No average, weighted average or median across sources, in any form. The prior is always one named source's published numbers, stored unnormalized and unrescaled; a split that does not sum to 100 within tolerance fails eligibility rather than being rescaled into shape.
5. **The descent is recorded, not only its outcome.** The selected source, its rank keys and its checks, plus every skipped candidate with its key values and reason (`no_split`, `h_excluded:<H*>`, `outranked`), are stored, so "why this source" is a recomputation rather than a claim. A rejected source also stays a candidate, so a reviewer can see why it was not rank 1.
6. **Same-tier disagreement surfaces both splits and does not stop the run.** When two or more eligible sources in the same R1 tier disagree by more than 15 percentage points on any region, the record keeps the ranked winner, stores the other split by name and URL as a conflict, raises no grade, adds a disagreement chip and leaves a human-judgement item. Averaging them is forbidden; stopping the whole analysis on a common event (two reports disagreeing about geography) would delete the allocation entirely.
7. **Absence is a state, and it is stated.** With no qualifying source the payload carries `state: "none"` with the pool counts, the keys searched and every skipped candidate; the prompt says no prior was found and forbids inventing one instead of silently omitting the block; every region is labelled `ungrounded` in the reader-facing text; the analysis continues on the model's own estimate. An absent field means "stored before this rule" and is never read as `none`.
8. **A manufactured uniform prior is refused, not relabelled.** The pipeline no longer fills a missing, non-finite or negative weight or mix entry with equal shares. An unusable allocation reply gets exactly one bounded retry, then the run stops at step 3 with the reason recorded, no matrix version stored and a distinct audit action; a parse failure is not retried, because that is the call-failure event with its own record. An explicit zero stays a value, and a region whose weight is real but whose mix is missing stops the run rather than being stored as "unestimated". A named source whose genuinely equal split every region quotes is stored and read normally; the signature being refused is the manufactured one, detected by one function at write time and by the same function at read time.
9. **Versions already stored that way are labelled at read time, never rewritten.** A stored matrix whose region weights are equal within the 3-dp epsilon and whose mixes are identical across regions carries a warning that says it is a uniform-fallback artifact and must not be used for analysis. The read path never fails and never repairs the payload.
10. **The prior is a constraint, and deviation is machine-computed.** The model adopts the prior or departs from it with a stated reason, direction and size in percentage points; the pipeline computes each region's deviation and the total variation itself and requires a reason only above the stated thresholds; an unreasoned departure gets one re-ask and then keeps the model's value labelled unexplained — never snapping it to the prior, because snapping merges "the model said X" with "the prior says X". The allocation section's grade rises to `B-` only for a clean single-source selection; `conflict` and `none` keep `C-` and attach a limitation sentence.

## Consequences

- Additive optional fields only — on `AnchorSource`, `anchor.regionPrior` and `MatrixRegion` (`priorWeight`, `weightDeviationPp`, `weightBasis`, `weightAdjustmentReason`). No schema break, no migration, no stored version altered. `schema.prisma` is regenerated in the same change (ADR-0211).
- Unchanged: the anchor's estimators, dedup and outlier exclusion; the step-3/4 chain; the cell derivation formulas; the pre-save consistency check; the correction re-derivation path; the search-query and LLM-call counts. The prior reads a by-product of a decision already made.
- Thresholds (10 %p region deviation, 15 %p total variation, 15 %p same-tier conflict, 2 years, 50 % definitional distance, ±3.0 %p split sum) live as named constants in `app/web-next/lib/region-prior.ts`, each citing the design section it implements.
- The screen gains three region-table columns (external prior with its source name, model estimate, difference), a state head label naming source and year, per-region chips, and the citation sentence that separates a quoted value from our own estimate. The prior columns are not rendered at all when the payload has no prior block.
- `none` is expected to be the common state for most industries — a low pass rate is a result, not a defect, and no prior is manufactured to raise it. In an environment with no web research configured, the prior is always `none`.
- The single-source choice removes the buffer an average would provide. The stored descent and skipped candidates are the compensating mechanism: one source can be challenged, an average cannot.
- Out of scope: the sensitivity route's own weighted mean, a profile-sourced split, automatic adjudication among conflicting sources, and any rescaling of a source's published numbers.

## Alternatives rejected

- **Pour the split out of a per-industry profile field.** Rejected by the user before the design: a profile value is a second dataset the anchor sources never acknowledged, and when the two disagree nobody can say which one is the prior.
- **Weighted-average the admissible sources by definitional distance.** Rejected (user decision 2026-12-14): mixing different scopes, periods and definitions manufactures false precision and reads as consensus.
- **Rank, rather than exclude, an ineligible source.** An ineligible source only needs the good ones filtered away to become rank 1, so eligibility cannot be a penalty.
- **Stop the analysis when no source qualifies.** Most industries publish no regional split; stopping there makes S1 unusable, and stopping is reserved for a failed call and a degenerate allocation.
- **Keep the uniform fallback and label it.** The label would be the only thing standing between a manufactured structure and every downstream consumer (S2 scoping, correction, propagation); the fabrication happens on the write path, so it ends there.
- **Snap a deviating allocation to the prior.** Snapping turns a departure into a quotation and destroys the distinction the label exists to preserve.
- **Average the two splits when same-tier sources disagree.** Hides exactly the disagreement the record is meant to surface, and produces a split no source published.

## Acceptance record

The user approved the design's four open questions in chat on **2026-12-14**, with the proposed defaults: thresholds 10 / 15 / 15 / 2; the 50 % definitional distance kept as an exclusion rather than a ranking penalty; `none` allocations stored with the `ungrounded` label and the limitation sentence; and a conflicting pair continuing the run with both splits shown and a human-judgement item left open. `DEC-20261214-04` records the uniform-fallback removal the prior depends on, and `DEC-20261214-05` the eight rulings the implementation made beyond the design. Implementation landed in **PR #1158** with the design, its spec entry and its registry row; the documentation follow-ups that point the deferred demand-context note at the per-region prior clause are **PR #1161** and **PR #1162**.

## Decision log

- 2026-12-14: the user reports the equal-share S1 report; `DEC-20261214-04` deletes the manufactured uniform fallback, adds the bounded retry and the read-time detector.
- 2026-12-14: the user approves the region-prior design in chat; the prior lands on the anchor's own evidence pool (PR #1158).
- 2026-12-14: documentation follow-ups land (#1161, #1162); this record is written so the grounding principle has an ADR of its own rather than living only in the design.
