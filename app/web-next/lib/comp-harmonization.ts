// @version 1.0.0
/**
 * comp-harmonization — ADR-0027 upward-bias floor for the comp-parity surface
 * (`POST /api/projects/[id]/comp-parity`, hr-integration-agent, B9).
 *
 * Two DIFFERENT questions share one `comp_benchmark` row and must not be
 * confused:
 *
 * 1. `gapPct` — a signed, informational comparison of the two medians
 *    (positive = the acquirer pays more). It is a metric, not money, and it
 *    may be negative.
 * 2. `annualCostDelta` — a COST, never a saving. It answers "what does
 *    harmonizing this job family/grade cost per year, at the post-integration
 *    floor?" Korean labor law (근로기준법 §94, unfavorable-change-to-employment-
 *    rules restrictions) prevents lowering compensation after integration
 *    regardless of direction, so ADR-0027 fixes the floor at
 *    `max(targetMedian, acquirerMedian)` — whichever side is higher — in BOTH
 *    comparison directions, and the skill states the same rule
 *    (`skills/compensation-harmonization-analysis` step 5: "a scenario where
 *    harmonization nets to a cost decrease indicates a modeling error").
 *
 * The delta is the day-one annual uplift over the acquirer's current run-rate
 * at that floor, clamped at zero:
 *
 *     delta = max(0, max(target, acquirer) − acquirer) × headcount
 *
 * The old formula, `(target − acquirer) × headcount`, made a higher-paying
 * target LOWER the modeled cost and reported a negative "cost" whenever the
 * target under-paid — exactly the downward bias ADR-0027 forbids (T-20261209-002).
 *
 * `harmonizedAnnualLaborCost()` exposes the floor cost itself, which is the
 * quantity ADR-0027's verification rule speaks about: in either direction the
 * harmonized cost sits at or above both sides' current run-rates and strictly
 * above the naive-average model.
 */

/** ADR-0027 post-integration floor: whichever side pays more, per job family/grade. */
export function harmonizationFloor(targetMedian: number, acquirerMedian: number): number {
  return Math.max(targetMedian, acquirerMedian);
}

/** Modeled annual labor cost at the harmonization floor (floor × headcount). */
export function harmonizedAnnualLaborCost(targetMedian: number, acquirerMedian: number, headcount: number): number {
  return Math.round(harmonizationFloor(targetMedian, acquirerMedian) * headcount);
}

/**
 * Annual harmonization cost above the acquirer's current run-rate at the
 * ADR-0027 floor. Clamped at zero: no direction may report a saving.
 */
export function harmonizationAnnualCostDelta(targetMedian: number, acquirerMedian: number, headcount: number): number {
  return Math.round(Math.max(0, harmonizationFloor(targetMedian, acquirerMedian) - acquirerMedian) * headcount);
}

/**
 * Signed median gap in percentage points (2 decimals), positive when the
 * acquirer pays more. Comparison metric only — see the header on the two
 * questions; never feed this into the cost line.
 */
export function compMedianGapPct(targetMedian: number, acquirerMedian: number): number {
  if (!(acquirerMedian > 0)) return 0;
  return Math.round(((acquirerMedian - targetMedian) / acquirerMedian) * 10_000) / 100;
}
