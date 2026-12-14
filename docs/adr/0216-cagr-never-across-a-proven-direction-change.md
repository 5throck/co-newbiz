---
lang: en
---

# ADR-0216: A CAGR is never taken across a proven direction change

- Status: Accepted (2026-12-13, from the user's recorded approval of the design — see the Acceptance record); implementation complete in PR #1138, the route-unification follow-up in PR #1146
- Date: 2026-12-13
- Deciders: workspace owner (human decision, chat approval of the design and its four thresholds, 2026-12-13); New Business Review Lead (PM, ADR approval)
- Reviewers: quant-methodologist (method and design); financial-analyst (the Python mirror and KPI paths); backend-engineer (the TypeScript helper and its callers); platform-lead (technical review); risk-officer (numeric review)
- Design of record: `docs/designs/2026-12-13-cagr-leg-segmentation-design.md` (spec `2026-12-13-cagr-leg-segmentation-design`); the design's own approval record carries the four threshold rulings and the two fix rulings; the companion methodology ruling for the weighted mean that consumes these values is `DEC-20261213-04`
- Related: ADR-0005 (run versioning), ADR-0092 (S1 market-sizing schema and the composite path), ADR-0018 (growth projection anchoring), ADR-0212 (S1 consistency), ADR-0215 (region split prior — the other half of the same sizing-methodology round)
- ADR trigger: unit-conversion / measurement methodology change — how a growth rate over a multi-period series is defined and reported, in four call sites and in stored payloads

## Context

Four places in the repository turned a series into a CAGR, and each used its own rule: one divided by the point count, one by the point count with a different endpoint guard, one by the year distance with a one-decimal round, and one divided a two-year interval by a hard-coded exponent of 3. The same fixture produced 7.7 % on one path and 11.8 % on the other. None of them looked at the interior of the series, so a rise followed by a fall was compressed into a single geometric mean.

The real data showed what that costs. A revenue series of 3,223.3 → 3,938.7 → 4,437.6 → 3,863.2 → 3,496.5 (KRW hundred-million) reported "+2.1 %" and the commentary called it a modest growth trend, while the series actually rose 17.3 % a year to 2023 and fell 11.2 % a year after it. 2.1 % is the residue of averaging a rise and a fall; it is not the growth rate at any point in the series. The number then feeds a rubric threshold (`cagr*100 >= pass`) whose verdict becomes a built-in S9 due-diligence item, and a stored composite path in the S1 matrix printed "+14.4 %" for a path that had grown 0.35 % over the whole period, which reads as "the market compounds at 14.4 % a year".

An extremum split is not the answer either: splitting at every strict local extremum fragments a five-point series into noise, and a minimum-leg-length rule alone splits a monotone series that happens to reduce error (one real series reduced SSE by 78.1 % while rising every year).

## Decision

1. **A CAGR is never measured across a proven direction change.** Growth is reported per monotonic leg, and the direction change is named. A series with no proven break keeps exactly the single CAGR it had before.
2. **Trend first, break second.** The overall trend is estimated before any break is searched, using Theil–Sen (the median of pairwise slopes) fitted to the level series. The median resists the last point, which drags an ordinary least-squares slope on a short series.
3. **At most one break, and it must earn its place.** A candidate interior break must leave at least three points on each side, and is accepted only when all four conditions hold: (i) each leg carries at least three points; (ii) the two legs' own trend signs are opposite; (iii) the two-line fit reduces the sum of squared errors by at least 60 % relative to the single trend; (iv) the second leg's move is at least 30 % of the first. Each condition blocks a different false positive — (ii) is what keeps a monotone series from being split by a large SSE reduction alone.
4. **Relative SSE reduction, not an information criterion.** AICc is undefined at five points with a four-parameter piecewise model, and even at six points it prefers the single trend for a visually obvious reversal. A penalty calibrated for short series rejects the structure it is meant to detect.
5. **No headline number when a break is accepted.** The result carries `headline = null` and a list of legs, each with its own CAGR and both endpoint years; every surface names the break year and presents the two legs that meet at it. A break belongs to both legs — it is the first leg's end and the second leg's start — and reporting it in only one makes a year disappear.
6. **The legs must compose back to the whole-period change.** `(1 + g₁)^n₁ × (1 + g₂)^n₂ = end / start`, where each `n` is the endpoint period distance in years, never the point count. This identity is the test of the break anchor, and it is pinned by tests.
7. **A stored composite path carries its basis.** Where a schema requires one number, the stored value keeps the legacy field and gains `bottomUpCagrBasis` (`single` | `last_leg`), the break period and the full leg list; a `last_leg` value is never printed alone, and the display decision lives in one function that every consumer calls. A path that reverses is never reported as a single headline growth figure.
8. **Boundaries are stated, not invented.** Fewer than two points, a non-positive start or end, missing interior periods, an unsupported grain, an all-flat series and a series too short to test a break each have their own named outcome; missing years are never interpolated, and calculation stays full-precision with rounding only in the display layer.
9. **One helper per language, pinned equal.** `cagrLegs()` in TypeScript and `cagr_legs()` in Python implement the same rules and are held to equality by a shared fixture, because the same rule written twice diverges — this repository already had two Python paths disagreeing on the same fixture. The four existing call sites use the helper; the two that only consume a number do not print legs.

## Consequences

- The four call sites now share one definition, and the hard-coded exponent is gone: the KPI path moves from 7.7 % to 11.8 % on the shared fixture, and its pinned test moves with it.
- An unbroken series is byte-identical to the previous result, so the change is visible only where a break is proven — the common case does not move.
- Thresholds (three points, opposite signs, 60 %, 30 %) are named constants with the design section beside them; they are a method decision owned by the design record and adjustable only through it.
- Stored payloads gain additive fields only (`bottomUpCagrBasis`, `bottomUpCagrBreakPeriod`, `bottomUpCagrLegs`); a payload without them is a pre-rule matrix, and a consumer that meets `last_leg` must print the legs. Reversal cannot be written by today's pipeline (cells are clamped to `[0, 0.25]` and the pre-save gate rejects out-of-range values), but it is reachable from pre-gate payloads and from any approved change that admits negative growth, so the reader is ready before the writer is.
- The rubric verdicts change where a break is accepted: the verdict uses the last leg, so a series that turned down fails a growth threshold it used to pass on an averaged residue.
- Downstream anchoring sees the last leg rather than `null`, so a business case no longer silently drops a reversed series' growth anchor; the source label says it is a recent-leg rate, not a single CAGR.
- Out of scope: more than one break, an on-screen leg table that would widen the summary-card contract, daily series, and any change to the ratio-aggregation sites (a weighted mean is a summary of components, not the CAGR of a path).

## Alternatives rejected

- **Split at every strict local extremum.** Fragments a five-point series into segments with no degrees of freedom left, and a one-year dip becomes a regime.
- **Apply only a minimum leg length.** A monotone series that reduces SSE by 78.1 % would be split despite having no direction change.
- **Leave the break decision to a person or a threshold-free heuristic.** Makes the output non-reproducible and moves a method decision into each run.
- **Decide adoption with AICc or BIC.** Undefined at five points and adverse to an obvious reversal at six; the penalty is calibrated for long series.
- **Report the single CAGR with a footnote about the turn.** The number is what readers and thresholds consume, and a footnote does not survive being stored in a rubric verdict.
- **Report only the last leg as the headline.** It is a true number for one interval and a false statement about the series, which is how the composite-path defect arose.
- **Use an OLS slope for the overall trend.** On short series the last point dominates it.

## Acceptance record

The user approved the design on **2026-12-13** and recorded three rulings with it: the four thresholds stand at their defaults (3 points / opposite signs / 60 % SSE reduction / 30 % move), with the three-point minimum fixed as a named constant because it alone decides whether a one-year dip is promoted; the KPI path's fixed exponent is corrected in the same change (7.7 % → 11.8 %) and its test updated, with a test added for the previously unguarded driver-tree value; and the composite path is made leg-aware in the same change, since a reversal becomes reachable once the cell clamp is lifted. Implementation landed in **PR #1138**; the industry sensitivity route was unified onto the same growth definition in **PR #1146** (the companion ruling `DEC-20261213-04` sets the weighted mean's sign filter, which is what those legs feed). The design's §11 records the implementation deviations, none of which changed a threshold or a gate.

## Decision log

- 2026-12-13: the user approves the design and its four thresholds; the helper, the Python mirror, the KPI exponent fix and the leg-aware composite path land (PR #1138).
- 2026-12-13: the companion weighted-mean ruling `DEC-20261213-04` includes negative and zero cells in the forward-demand mean, so the growth values this record produces are consumed without a sign filter.
- 2026-12-14: the sensitivity route is unified onto the same definition (PR #1146); this record is written so the measurement rule has an ADR rather than living only in the design.
