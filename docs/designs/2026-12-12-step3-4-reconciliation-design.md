---
title: Step 3/4 reconciliation — make the S1 region weights the single structural chain so the 배분 table and the 셀별 baseline band present the same shares
status: approved
date: 2026-12-12
owner: quant-methodologist (design), backend-engineer (implementation — pipeline/guard/tests), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-sizing.ts, app/web-next/components/stages/market/SizingCharts.tsx, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md (Amendment 2026-12-12, revised herein), docs/designs/2026-12-11-region-degeneracy-detection-design.md, docs/designs/2026-12-11-anchor-source-dedup-design.md
spec: 2026-12-12-step3-4-reconciliation-design
---

# Design — Step 3/4 Reconciliation: one structural chain, weights authoritative

> **Amendment 2026-12-14 (supersedes the uniform-fallback parts below)**: the fallbacks described in
> "Guard migration", "What happens to the uniform fallbacks" and "Per-region mechanical note" are
> **deleted**. A step-3 reply that parses but cannot form a distribution (no regions, a missing region,
> a missing/non-finite/negative weight or mix entry, a region mix summing to zero) now gets one bounded
> retry and then stops the run — no uniform weight, no uniform mix, no matrix version stored. An explicit
> `0` weight / `0` mix entry stays valid, exactly as this design already said. The `균등 분배 {U}%` text in
> the per-region note survives **only as a comparison point** (how far a weight sits from an even split),
> never as a stored value. Decision: `docs/decisions/DEC-20261214-04.md`; behaviour, read-time detection
> and tests: `docs/designs/2026-12-12-s1-consistency-design.md` Amendment 2026-12-14 §11. Everything else
> here (single structural chain, derivation formulas, residual passes, guard) stands unchanged.

All prose is English; Korean appears only inside backticks (UI strings, stored-note copy,
error messages). Code paths are relative to `app/web-next/` unless stated.

Line numbers for `lib/market-sizing-pipeline.ts` are as read on 2026-12-12, before this
design was implemented. The implementation is uncommitted in the working tree, so the live
file has moved past these numbers. The implementer anchors on code shapes, not line numbers.

## Problem (conclusion first)

The S1 screen shows market shares from **two independent LLM proposals of the same latent
quantity**, and they disagree. In `lib/market-sizing-pipeline.ts`:

- **Step 3** (권역·세그먼트 배분, :1141–1192) runs one LLM call that proposes per-region
  `weight` (fallback `Math.round(100 / REGIONS.length)` = 17 at :1167) and per-region
  segment `mix` (fallback `Math.round(100 / segs.length)` at :1170). These weights feed
  **only the display surfaces**: the RegionTable weight column, the share pie
  (`components/stages/market/SizingCharts.tsx` — `value: r.weight` for the pie, the
  `{r.weight}%` column), and the declaredScope positive filter (:2093, `r.weight > 0`).
  They are never multiplied into any baseline.
- **Step 4** (셀별 CAGR·시나리오 밴드, :1194–1327) runs a **second, separate** LLM call
  (:1208–1214) that independently proposes per-cell 2026 baselines, which are then scaled
  by `scale = anchorTotal / rawTotal` (:1234) and re-reconciled by `k = anchorTotal /
  totalNow` (:1258–1266).

Nothing ties step-3 weights to step-4 cells. The two surfaces therefore present shares
from two independent samples of the model's belief — the user-visible defect: the 권역·세그먼트
배분 (step 3) section and the 셀별 CAGR·시나리오 밴드 (step 4) section show **different
market shares for the same regions on the same screen**. This is structural, not a bug in
either call; each is doing what its prompt asked.

This also completes the degeneracy picture (design 2026-12-11-region-degeneracy-detection,
PR #1116): the identical-trajectory defect (아시아(중국 제외)/중동·아프리카/중남미·아프리카/
중남미·기타 showing identical all-year shares) arises when weight-level ties (omitted
regions all getting the uniform fallback) or copy-identical step-4 rows produce identical
`baseline2026` + `cagrBase` signatures. The known degeneracy defect is now **flagged** on
stored matrices whose runs detect it; but flagging a tie inside each layer does nothing
about the layers **disagreeing with each other** — the second, new defect.

## Decision

**Option A — weights authoritative (single-chain).** Step 3's outputs become the sole
structural source: `baseline2026` cells are **derived mechanically** from
weight × mix × anchorTotal, and the step-4 LLM call shrinks to CAGR + band overrides only
(its baseline proposal is dropped). One estimation chain results:

```
anchor (step 2, web-grounded multi-source consensus)
  → region weights (step 3 LLM, allocExcerpts + demandLine + calibration constraints)
    → segment mixes (step 3 LLM, same call)
      → baseline2026 cells (mechanical derivation — no LLM proposal)
        → CAGR + band overrides (step 4 LLM, growthExcerpts grounding)
```

Every share shown anywhere on the screen traces to exactly one derivation; the two
surfaces cannot disagree, by construction. This kills the coherence defect without a
reconciliation-after-the-fact and removes one redundant quantitative LLM proposal.

### Why A over B and C (method reasoning)

Two independent proposals of one quantity is not triangulation — it is double-counted
judgment whose disagreement is guaranteed by independent sampling. Triangulation in this
pipeline already happens where it belongs: at the **anchor** (step 2, R3 web-verified
multi-source consensus with dedup and outlier exclusion). The structural layer should
chain off that anchor, not re-sample it. Under A the anchor constraint is enforced
**exactly** (weights × anchor sums to the anchor before rounding) instead of approximately
(today's step-4 prompt asks for `합계 ≈ ${anchorTotal} ± 15%` — LLM drift around the anchor,
then corrected by scale). The number of free structural parameters also drops to what one
reviewable table already shows: weight + mix per region in RegionTable, each with its
`adjustment` narrative.

**Option B (cells authoritative)** rejects: recomputing `regions[].weight` := cell-derived
share after step 4 would make step-3's judgment — and its grounding work (allocExcerpts,
Amendment 2026-12-11, PR #1114) — decoration. Worse, it creates a **new** coherence defect
of its own: the `adjustment` narrative explains LLM-proposed weights that would no longer
be the stored weights (they become derived), so the text and the number would diverge —
the same defect class, one layer up. B also needs C's divergence reporting to stay honest
about the discarded LLM weights, so its diff is not actually smaller once honest.

**Option C (detect-and-flag only)** rejected as the end state: a tolerance guard
(|weight-derived share − cell-derived share| > tol → flag) leaves the contradiction
visible on the screen — two number sets, one flag saying they disagree but no answer to
"which is right". The user's complaint is precisely that the sections contradict; flagging
documents the defect instead of removing it. C's machinery is still worth **one regression
test** under A: assert the divergence is zero (coherence test below).

### Honest cost of A, and mitigation

Step-3's weight prompt currently carries lighter grounding than step-4's baseline ask had:
`allocExcerpts` (2 queries, context-only — values may not be copied from excerpts, by
R6's anti-fabrication rule), `demandLine` (completed downstream-industry sizes and
growth), and `calibrationConstraints`. Step-4 additionally saw `growthOutlookContext` —
but those excerpts inform **growth**, not 2026 structure, so the structural grounding set
for weights is the right one, and it already exists (Amendment 2026-12-12 in
docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md feeds allocExcerpts into
this exact call). The residual: the step-4 second opinion on structure is gone — a
reviewer who disagrees with the weights no longer has the cells as an alternative reading.
The exit is the existing pendingInput (`인접 공시시장 프록시로 가중치 검증`) plus the
mechanical note (below) disclosing exactly how cells were derived; the honest state is
"one structure, disclosed derivation", not "two plausible structures nobody reconciled".

## Reconciliation math (exact)

Step-3 parsed output, after the existing per-region fallbacks, gives raw weights
`w_i` (i over 6 regions) and raw mixes `m_ij` (j over that matrix's segments):

1. **Weight normalization.** `W = Σ_i w_i`. If `W ≤ 0` → the new weight-sum guard throws
   (below). Otherwise `ŵ_i = w_i / W`. The raw sum `W` is a mechanical fact: when
   `W ≠ 100`, the step-3 stored summary states the sum and the normalization (the prompt
   asks for `weight 합계 100`, so `W ≠ 100` means the LLM missed its contract and the
   pipeline corrected it — that must be visible, not silent, per the no-silent-rescale
   rule this role enforces).
2. **Mix normalization, per region.** `M_i = Σ_j m_ij`. If `M_i ≤ 0` (mix object present
   but every key invalid → `num` folded to 0) → the region's mix is replaced by the
   uniform fallback `Math.round(100 / segs.length)` per key (the existing fallback value
   semantics, now applied at region level) and the region is marked mix-fallback for
   origin tracking. Otherwise `m̂_ij = m_ij / M_i`.
3. **Derived cell.** `b̂_ij = anchorTotal × ŵ_i × m̂_ij`, stored as
   `Math.round(b̂ × 1000) / 1000` — the same 3-decimal rounding as today (:1252).
4. **Anchor reconciliation (two passes).** Because Σŵ = 1 and Σ_j m̂_ij = 1 for every
   region, `Σ_ij b̂_ij = anchorTotal` exactly before rounding; 3-decimal rounding can
   drift the stored total by at most 18 × 0.0005.
   - **Pass 1 — rounding reconciliation `k` (retained, meaning narrowed).** The existing
     block (:1258–1266): `totalNow = Σ stored`; if `totalNow > 0`, `k = anchorTotal /
     totalNow`, multiply and round. On its own this pass does **not** make the stored
     total equal the anchor: each cell rounds independently again, so a residual of up to
     a few grid units survives (review simulation: about 63% of random runs, up to
     $0.004B). `|k − 1|` is bounded by rounding drift; it is reported as the mechanical
     fact it is (below), not as a scale correction.
   - **Pass 2 — grid residual.** In grid units (0.001B): `residual = round(anchorTotal ×
     1000) − Σ cells`. Move ±1 grid unit per cell until the sum equals the anchor on the
     grid; a cell is never made negative. Cells that hold the same value move as one
     group when a group no larger than |residual| exists. When no group is small enough
     (|residual| smaller than every tied group), only the front cells of the smallest
     group move and the stored tie breaks; the number of moved units is stated in the
     stored note (as `격자 단위 분배(동률 묶음 우선)`, not "largest cell").
   - **Degeneracy is decided on the pre-residual values.** The tie break above is the
     common case, not the edge case: with uniform six-region weights the 12-cell tie group
     is larger than |residual| whenever a residual exists, so deciding on stored cells
     lost the marker in about 80% of simulated runs. The helper therefore also returns
     `preResidualBaseline` (the cells right after the `k` pass, `null` when both passes
     are skipped), and the pipeline passes that to `markDegenerateRegions`. Regions tied
     after normalisation and the `k` pass stay flagged; stored cells stay exactly
     reconciled to the anchor; a near-tie that the `k` pass leaves unequal is not flagged.
     `markDegenerateRegions` itself is unchanged — its caller now decides which values to
     judge.
   - **What is claimed.** The stored total equals the anchor **on the 0.001B grid**. The
     step-4 note states the stored total and the anchor; it says "equal" only when the
     residual is 0 and the anchor is itself on the grid, otherwise it says reconciliation
     was not possible. `totalNow = 0` (every cell below grid resolution) skips both passes
     and the note says the baseline was not reconciled.
   - Both passes live in the exported pure helper `reconcileDerivedCells`, so they are
     unit-tested and simulatable without the pipeline. Its only caller is the pipeline
     step 4; the added result field is additive and the function signature is unchanged.

Coherence (what is actually guaranteed): the share of region i implied by the cells is
`Σ_j b_ij / Σ_i'j b_i'j = ŵ_i = w_i / W` before rounding. Stored weights are rounded to
3 decimals and stored cells are rounded and residual-adjusted, so the pie, the weight
column and the cell-derived share agree **to rounding** — not exactly. No stored note
claims exact agreement.

**CAGR** is unchanged in mechanism: the reduced step-4 call asks for `cagr` and
`overrides` only; per-cell clamp `[0, 0.25]` and the `0.05` fallback (:1253) survive as
they are; `bandFor` (`lib/market-sizing.ts` :306) is untouched.

## Guard migration — `assertUsableBaseline` → `assertUsableWeights`

Today `assertUsableBaseline(rawTotal, totalNow)` (:363–366, exported; called at :1270
only when `cagrJson !== null`) fails the run when the LLM baseline collapses to an
all-zero interpretation, because `scale` and anchor reconciliation would both be
powerless and an all-zero matrix would be saved as a version. Under derivation, the
failure modes move upstream to the weights:

- New exported guard **`assertUsableWeights(rawWeightSum: number): void`** in
  `lib/market-sizing-pipeline.ts`, replacing the old export (no dead code): throws
  `기준선 구조가 모두 0 가중치로 해석되어 분석을 완료하지 못했습니다 — 재분석으로 재시도하세요`
  when `rawWeightSum ≤ 0`. Same posture as the old guard: no fabricated uniform fill, the
  matrix version is not saved, re-analysis is the only recovery.
- Call condition, parallel to today's: **`if (allocJson !== null) assertUsableWeights(W)`**
  — the guard targets parsed step-3 completions only; a fully failed step-3 call
  (`allocJson === null`) leaves all six weights at the uniform fallback 17, which is the
  skeleton contract (Wave C-3), not a pathology.
- Negative or non-finite weight at parse time joins the existing fallback condition
  (region gets the uniform prior and is weight-fallback for origin tracking) — a negative
  weight would poison normalization with negative baselines, which is fabrication
  adjacent, so it is folded to the prior like any other invalid value.
- The step-4 call of the old guard is **deleted**: `totalNow > 0` is guaranteed by
  construction whenever `W > 0` (anchorTotal is positive — consensus mean of positive
  estimates, or `r2(median || 1.0)` floor). The old guard's unit tests in
  `tests/unit/sizing-matrix-guard.test.ts` migrate to `assertUsableWeights` (including
  the source-shape assertions at :98–99, which pin the exact call site text).

## What happens to the uniform fallbacks

- **Weight fallback** (omitted/invalid region → `Math.round(100 / REGIONS.length)` = 17,
  :1167): **kept, now load-bearing** — it feeds the derivation, so it shapes baselines.
  This is the honest uniform prior, and the ties it creates are exactly what degeneracy
  detection flags (below). Not silently new: today's fallback already determined the
  displayed weight; under A it additionally determines the displayed baseline, and the
  flag + mechanical note disclose both.
- **Mix fallback** (omitted key → `Math.round(100 / segs.length)`, :1170): **kept**, same
  status. Whole-mix-invalid (`M_i ≤ 0`) is the one new branch: uniform mix per key plus a
  mix-fallback origin mark.
- **Step-4 uniform baseline fallback** (`anchorTotal / (REGIONS.length * segs.length) *
  scale`, :1251): **removed** — step 4 never fabricates baselines again. The formula
  survives only implicitly: when every region is weight-fallback and every mix is
  fallback, the derivation mathematically yields `anchorTotal / (REGIONS.length ×
  segs.length)` per cell — the same numbers the offline skeleton produces today, so the
  Wave C-3 skeleton shape is preserved end-to-end when both LLM calls fail.

## Degeneracy detection adaptation — same helper, new upstream provenance

`markDegenerateRegions` (`lib/market-sizing.ts` :350–374) is **unchanged**: it groups on
exact stored `baseline2026 ⊕ cagrBase` signatures at its existing call site (:1276), and
under A the stored baselines are derived, so weight-level ties (identical weight+mix rows)
surface as baseline ties automatically — detection moves to where the tie originates
without touching the helper. The CAGR dimension of the signature also stays meaningful:
identical derived baselines with distinct CAGRs are **not** grouped (correct — the
trajectories differ).

`valueOrigin` tracking (:1242–1255) extends: the per-region fallback map gains step-3
sources — weight fallback and mix fallback — so a region's origin is `"fallback"` when
**any** of {weight fallback, mix fallback, any CAGR cell fallback} fired, `"llm"` only
when all three layers came from LLM answers. Conservative judgment preserved: a partially
estimated region must not present itself as fully estimated.

The summary/pendingInputs surfacing (:1286–1327) is untouched in mechanism, but the
degeneracy input moved: `markDegenerateRegions` receives `preResidualBaseline`, not the
stored cells (see Pass 2). Degenerate groups and fallback-only regions are named in the stored step-4 summary and in
`퇴화·폴백 권역 실제 수치 입력(...)`, exactly as PR #1116 shipped.

## Mechanical reporting (scale/k) and the skeleton path

- `scale` (first-pass rescale of LLM dollar guesses) **disappears** — there are no LLM
  dollar guesses to rescale. No `rawTotal` either.
- `k` survives as the first-pass rounding corrector; it and the grid-residual result are
  reported once in the step-4 stored summary; `W` and the normalization are reported once
  in the step-3 stored summary (the revised amendment language below fixes the exact
  copy). Each region's `adjustment` carries its own mechanical statement (per-region
  note, below). All appends use the established post-summarize pattern (direct append to
  the stored string, immune to LLM rewriting).

### Per-region mechanical note (Amendment 2026-12-12 §1·§2, as implemented)

Each region's stored `adjustment` **begins** with the mechanical statement; the LLM
rationale sentence (or the unchanged honest-fallback marker) and the ` — 검증 전`
suffix follow:

```
기계 산출: 가중치 {w}% — 균등 분배 {U}% 대비 {±N%p | 동일} · {weight origin} · 앵커 $${anchor}B × 가중치×믹스로 기준선 셀 구성(소수 3자리 반올림) — {LLM rationale | 근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요} — 검증 전
```

- `{w}` is the **normalized** stored weight (3 decimals); `{±N%p}` is its delta to the
  uniform prior `U`.
  **Superseded in part (2026-12-14b)**: the first clause's reference point is no longer
  the uniform share. The note now opens with the weight's actual basis
  (`앵커 근거 {출처}의 권역 분해 {p}% 인용` / `… 대비 {±d}%p(모델 조정)` /
  `근거 미제시` / `앵커 근거에 권역 분해가 없어 외부 벤치마크 없음 — 모델 추정`) and
  keeps the even-split wording only for a legacy uniform-fallback artifact — see
  `docs/designs/2026-12-12-s1-consistency-design.md` §5.6, Amendment 2026-12-14b. The
  text below is the historical record of the 2026-12-12 composition, kept unchanged.
- `{weight origin}` is one of: `웹 발췌 맥락 기반 LLM 추정` (allocExcerpts present),
  `발췌 없음 — 맥락 없이 LLM 추정` (allocExcerpts empty), `미응답·무효 가중치 — 균등
  {U}% 폴백` (region missing or weight invalid), `step 3 미응답 — 균등 {U}% 폴백`
  (step-3 call failed).
- The note says cells are built as anchor × weight × mix with 3-decimal rounding. It does
  not claim the cell share equals the weight exactly.
- The order differs from the amendment's §1 sketch, which put the mechanical clause after
  the LLM sentence: the cross-domain review required the mechanical statement first,
  because the user-facing complaint was that the column gave no explanation of how the
  weight was derived. The amendment's demand-context clause (`수요 맥락 제시: …`) was
  **not** added on that 2026-12-12 pass; it was **superseded rather than left
  outstanding** — "where did this weight come from" is now answered by the region-prior
  clause (`priorClause`, `lib/market-sizing-pipeline.ts`) that Amendment 2026-12-14 added
  to the same note, which names the cited prior, its label and the deviation from it
  (`docs/designs/2026-12-14-region-share-benchmark-prior-design.md`, PR #1158).
- **Skeleton path semantics change, deliberately and honestly**: today `cagrJson === null`
  forces uniform baselines + 0.05 CAGR everywhere. Under A, baselines derive from weights
  regardless of step 4, so a run where step 3 succeeded but step 4 failed stores
  **LLM-structured baselines with fallback CAGRs** — more useful for manual completion and
  equally honest (origin flags and degeneracy markers cover every fallback cell). A run
  where **both** calls failed still yields the uniform skeleton (`anchorTotal / 18`
  per cell), so the legacy skeleton shape survives the double-failure case. Matrices
  where any of this happened carry the same `synthesized`/confidence markers as today.

## Revision of pending Amendment 2026-12-12 (lands together with this design)

The proposed amendment "step 3 applied-weight mechanical basis" in
`docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md` (uncommitted, another
session's file — **revised here at content level; its own text is not edited by this
dispatch**) states that weights are display-only and are not multiplied into baselines.
Under Option A that language would be false at landing time, so the amendment lands in
this doc's revision, not in contradiction. Its mechanical-note **format** (per-region
delta note, layering rules, post-summarize appends, honest markers, R7 transparency) is
unchanged — only the applied-basis statements flip. Revised pieces, to be applied to the
amendment text when both land:

1. **Data-flow section (검증된 데이터 흐름), "가중치의 적용 범위" paragraph** — replaced by:

   > **가중치의 적용 범위(2026-12-12 step3-4 정합 설계로 수정)**: `regions[].weight`와
   > `regions[].mix`는 기준선 셀을 **기계적으로 구성한다** —
   > `baseline2026[i][j] = anchorTotal × (w_i/Σw) × (m_ij/Σ_j m_ij)`, 뒤에 라운딩 재정합
   > `k`가 붙는다. 소비처는 배분 표의 가중치·믹스 열, 점유율 파이, scope 선언의 양수
   > 필터, 그리고 이제 기준선 셀 전체다. step 4에는 별도 기준선 제안 호출이 없다(CAGR과
   > 밴드 오버라이드만 요청한다).

2. **Problem section, closing sentence** — the "표기용 추정값" clause flips:

   > 사용자가 본 가중치는 앵커를 그 비율로 쪼개는 **메커니즘**이다 — 노트가 이 도출·적용
   > 체인을 말하지 않으면 "적용"은 계속 설명되지 않은 채로 남는다.

3. **§4 step-3 summary note** — normalization replaces the display-only clause:

   > ` 기계 산출: 가중치 합계 {Σ}%{ · {Σ}≠100 — {100/Σ×} 배율로 정규화 후 셀 구성} —
   > 미응답 권역 {N}개는 균등 {U}% 폴백 적용 · 가중치×믹스로 기준선 셀 구성(step 4 별도
   > 기준선 제안 없음)`

   (`Σ = 100`이면 정규화 절을 생략한다. Σ는 정규화되지 않은 원문 숫자의 합 — 그 사실
   자체가 기계적 진실이다.)

4. **§4 step-4 summary note** — the `rawTotal × scale` clause is dropped; `k` remains:

   > ` 기계 산출: 가중치·믹스 유도 기준선 — 라운딩 재정합 k ${k}{ · 라운딩 잔여 ${n}격자(0.001B) 격자 단위 분배(동률 묶음 우선)} → 저장 합계 ${sum}B = 앵커 $${anchor, 소수 2자리}B(0.001B 격자 기준)`

   (k는 소수 3자리. 잔여 절은 옮긴 격자가 있을 때만 있다. 잔여는 동률 묶음 또는
   그 앞쪽 셀에 놓이므로 "최대 셀에 분배"라고 쓰지 않는다. 앵커는 파일의 다른
   표기와 같이 `toFixed(2)`로 찍는다. 격자 위에서 같지 않으면 `→ 저장 합계 ${sum}B
   ≠ 앵커 $${anchor, 소수 2자리}B(0.001B 격자 정합 불가)`로 쓴다. 두 패스가 실행되지
   않은 경우(유도 셀 합계 0)에는 ` 기계 산출: 유도 기준선 합계 0 — 정합 미실행(모든
   셀이 0.001B 격자 해상도 미만)`을 쓴다 — 정합을 주장하지 않는다. 앵커는 항상
   `r2`라서 0이면 이 분기에 닿고, 셀 수가 많은 소형 앵커(모든 셀 < 0.0005B)도
   닿을 수 있어 "앵커 0"으로만 적지 않는다.)

5. **Delta clause — narrowed in implementation**: for the two fallback origins
   (`step 3 미응답`, `미응답·무효 가중치`) the per-region note reads `균등 분배` with no
   delta — the stored weight of a fallback region is the uniform prior (rescaled when
   W ≠ 100), so a delta against the rounded {U} is noise. LLM-estimated origins keep
   `균등 분배 {U}% 대비 {±N%p | 동일}`; the honest-fallback marker is unchanged; §1's
   demand-context clause (`수요 맥락 제시: …`), deferred here on 2026-12-12, is
   **superseded rather than still pending**: the "where did this weight come from"
   evidence now comes from the region-prior clause of the same per-region note
   (`priorClause`, `lib/market-sizing-pipeline.ts`), specified by Amendment 2026-12-14 and
   landed in PR #1158 (`docs/designs/2026-12-14-region-share-benchmark-prior-design.md`),
   which names the cited prior, its label and the deviation from it; §2's
   both-elements-present rule keeps its substance with the mechanical
   statement first; §3 allocExcerpts-absence transparency
   (`권역 배분 근거 발췌 없음 — 맥락 없이 추정됨`), §5 no-re-ask recommendation, §1's
   honest-fallback marker text.
6. **Amendment test-plan adjustments at landing**: item 3 gains the normalization-clause
   assertion; item 4's expected values change (no `rawTotal`/`scale` reproduction — `k`
   from the derivation; the skeleton-path absence assertion **flips to presence**, since
   derived baselines now exist on the skeleton path whenever `totalNow > 0`). Items 1, 2,
   5, 6 keep their shape.

## Scope and legacy compatibility

Takes effect on the **next re-analysis**. Recorded matrices store `baseline2026` as
data; rendering never re-derives from weights, so a legacy matrix keeps showing whatever
it stored — including, for the reported deal (01M9CQ8PMNF9DRGS8D7AD036C7), the known
degeneracy tie (flagged per PR #1116 on its own re-analysis) and the step3/step4 share
contradiction (no flag exists for that in legacy data; it is fixed forward, not
retro-labeled). `isCompleteSizingMatrix` checks structural presence only, so legacy
matrices pass and render unchanged. No migration, no backfill, no schema change.

## Explicitly unchanged

- **Step-3 prompt contract**: requested fields (`weight`/`mix`/`adjustment`), all six
  regions, `weight 합계 100`, mix sums 100, the Amendment 2026-12-11 enhanced adjustment
  wording, and its grounding inputs (`demandLine`, `calibrationConstraints`,
  `allocRegionContext` from `allocExcerpts`).
- **Step-4 prompt, reduced but surviving parts**: the `cagr` and `overrides` asks, their
  clamps and fallbacks, and `growthOutlookContext` (growth excerpts) injection. Only the
  `baseline` ask is dropped.
- **Step 2 anchor triangulation** (R3 search + extract verification, dedup, outlier
  exclusion, consensus mean / median floor) — the chain's root is untouched.
- **Step 5 consistency block** (:1329 onward): bottom-up CAGR reads the same stored
  fields; its semantics are unchanged, its inputs are now coherent with the weights.
- **`markDegenerateRegions`, `bandFor`, `regionTotal`, `projection2030`, `global2026`,
  `isCompleteSizingMatrix`** — all shared helpers in `lib/market-sizing.ts`.
- **UI components**: `RegionTable`, the share pie, `SizingScenarioCharts`, all locale
  files — no component change; they consume the same fields, whose values are now
  mutually consistent. No new flags or strings on the UI side.
- **`declaredScope` filter** (`r.weight > 0`, :2093): semantics unchanged — a weight-0
  region legitimately derives 0 cells and is excluded from the declaration.
- **Anchor-source dedup design (2026-12-11), region-degeneracy design (2026-12-11),
  step-3 grounding Amendment 2026-12-11** — all stand.
- **Existing `pendingInputs` items** (step-3 proxy validation, step-4 CAGR source and
  override documentation, degeneracy real-values item).
- **No new LLM call** — one fewer quantitative ask; no new web query; no database schema
  change; no migration.

## Test plan

Extend `tests/unit/market-sizing-web-grounding.test.ts` (pipeline lib-level, stubbed LLM
JSON seams) and migrate `tests/unit/sizing-matrix-guard.test.ts`:

1. **Coherence (the reported defect, regression-locked)**: stub step 3 with distinct
   weights/mixes and step 4 with CAGRs only — for every region, the share implied by
   stored `baseline2026` equals `w_i / W` to 3 decimals, and equals the pie/weight-column
   value. This is Option C's divergence assertion, pinned at zero.
2. **Reconciliation math**: exact-cell assertion `baseline2026[i][j] == round3(anchor ×
   w_i/W × m_ij/M_ij)` before `k`, and `round(Σ stored cells × 1000) == round(anchorTotal
   × 1000)` after both passes — exact on the 0.001B grid, for a small anchor ($0.3B)
   with awkward weights and a large anchor ($480.37B); each stub is chosen so that the
   `k` pass alone leaves the total short. `reconcileDerivedCells` unit cases pin ±grid
   distribution, tied-group preservation, no negative cell, the `totalNow = 0` skip and
   the off-grid anchor (`exact: false`); `preResidualBaseline` holds the post-`k` values
   when a front-cell move splits a stored tie.
   - Pipeline case (fails on stored-cell judging): uniform six-region weights, equal CAGR
     rows, anchor $44.11B (the pipeline anchor is always `r2`) → cells 3.676, sum 44.112,
     residual −1 moves one front cell to 3.675; all six regions keep `degenerateWith`
     (5 codes each) and the stored total is 44110 grid units.
3. **Weight-sum normalization**: raw weights summing to 102 (and to 87 in a second stub) —
   stored cells match the normalized math and the step-3 summary carries the sum +
   normalization clause; a sum-exactly-100 stub carries no normalization clause.
4. **Guards**: parsed step-3 with all weights explicit-zero → `assertUsableWeights`
   throws, no version saved; `allocJson === null` → uniform skeleton, no throw; region
   with all-invalid mix → uniform mix fallback + origin `"fallback"`; negative weight →
   folded to the uniform prior + origin `"fallback"`.
5. **Degeneracy on derived values**: step 3 omits two regions entirely → both derive
   identical baselines → `degenerateWith` groups them; control: same derived baselines
   but distinct CAGRs → **not** grouped (signature still spans CAGR); skeleton path
   (`cagrJson === null`) with parsed step 3 → baselines carry LLM structure, CAGRs 0.05,
   origin `"fallback"`, degeneracy/summary markers present.
6. **Mechanical reporting / layering**: step-3 stored summary contains the weight-sum +
   derivation-chain clause; step-4 stored summary contains the `k` clause and contains no
   `scale`/`rawTotal` text; both clauses are appended to the stored string (present after
   `summarize`), not inside LLM-authored prose.
7. **Legacy compat**: a stored pre-change matrix (baselines unrelated to weights) passes
   `isCompleteSizingMatrix`, renders unchanged, no crash — and shows no derivation note
   (notes live only in summaries written by their own run).
8. **Regressions**: existing dedup, degeneracy, grounding, and skeleton cases stay green;
   migrated `assertUsableWeights` cases replace the `assertUsableBaseline` describe block
   including the call-site source-shape pins.

## i18n-lint baseline impact (estimate)

`scripts/co-newbiz/i18n-lint.baseline.json:222` pins the pipeline file at **186** Korean
lines (comments excluded by the linter). Under A: the guard swap is count-neutral (one
Korean error line out, one in); the reduced step-4 prompt literal drops its baseline
clause (≈ −1 line); the revised summary suffixes and any new pendingInput wording net
roughly **+4 to +6** lines vs today's 186 → expect ≈ **190–192**. Exceeding the committed
baseline fails `bun run lint:i18n`, so the implementation PR must regenerate the baseline
(`bun scripts/co-newbiz/i18n-lint.ts --update`) in the same change; the exact number is
whatever the regenerated count is, not the estimate.

## Risks and limits

- **Prompt-grounding asymmetry** (the honest cost of A, see Decision): step 3's grounding
  set is structural and lighter than step 4's former baseline ask; mitigated by
  allocExcerpts (already feeding this call), demandLine, calibrationConstraints, and the
  mechanical note disclosing derivation. Residual accepted and disclosed.
- **Weight quality becomes the sole structural source**: a degenerate step-3 response now
  propagates to every baseline (today step 4 could, by luck, differ). The trade is
  deliberate: propagated structure is flagged as one unknown — not presented as two
  independent half-unknowns that happen to disagree. Degeneracy/origin flags cover the
  propagated case end-to-end.
- **Normalization semantics**: normalized weights may differ from the LLM's declared
  intent when `W ≠ 100`; the step-3 note states the raw sum and the correction, so the
  rescale is never silent (the defect class this role exists to catch).
- **`k` is near 1 always** and does not by itself make the stored total equal the
  anchor; the grid-residual pass does, on the 0.001B grid (which step-5 sums and UI
  totals assume). The residual pass moves whole grid units, so it can shift a cell's
  third decimal by one unit and — when every tied group is larger than the residual —
  break an exact tie between derived cells. The moved unit count is stated in the note.
- **Run-to-run**: the structure is fully determined by the step-3 seam, which improves
  stub-level determinism (ADR-0005 discipline); live runs still vary with the LLM, and
  run-level provenance rules are unchanged.

## Implementation split

- **backend-engineer row**: derivation replacing the step-4 cell baseline build,
  `assertUsableWeights` replacing `assertUsableBaseline` (export + call site + helper
  comment), valueOrigin extension to step-3 fallbacks, revised summary/pendingInputs
  strings (revised amendment language above), all tests (1–8), i18n baseline
  regeneration.
- **frontend-engineer row**: none — no UI change under this design.
