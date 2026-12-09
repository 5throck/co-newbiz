// comp-harmonization (ADR-0027 upward-bias floor, T-20261209-002) — the
// two-direction sign test the ADR makes mandatory: a target-higher case and an
// acquirer-higher case must both model harmonization as a COST, and a
// higher-paying target must never LOWER it. DB path (POST comp-parity) is
// covered in s9-depth-routes.test.ts.
import { describe, expect, test } from "bun:test";
import {
  compMedianGapPct,
  harmonizationAnnualCostDelta,
  harmonizedAnnualLaborCost,
  harmonizationFloor,
} from "../../app/web-next/lib/comp-harmonization.ts";

const M = 1_000_000;

describe("ADR-0027 floor — whichever side is higher", () => {
  test("target higher, acquirer higher, and equal medians all resolve to max()", () => {
    expect(harmonizationFloor(85 * M, 78 * M)).toBe(85 * M);
    expect(harmonizationFloor(70 * M, 78 * M)).toBe(78 * M);
    expect(harmonizationFloor(80 * M, 80 * M)).toBe(80 * M);
  });
});

describe("harmonizationAnnualCostDelta — cost, never a saving", () => {
  test("target-higher: raises the modeled cost (target sets the floor)", () => {
    // 85M target vs 78M acquirer, 12 heads → bring the acquirer up to 85M.
    expect(harmonizationAnnualCostDelta(85 * M, 78 * M, 12)).toBe(84 * M);
  });

  test("acquirer-higher: zero uplift, never negative (acquirer already at the floor)", () => {
    // The old (target − acquirer) formula reported −48M — a "saving" on a cost line.
    expect(harmonizationAnnualCostDelta(70 * M, 78 * M, 6)).toBe(0);
  });

  test("equal medians: no harmonization cost", () => {
    expect(harmonizationAnnualCostDelta(80 * M, 80 * M, 25)).toBe(0);
  });

  test("monotone in the target median — raising the target can never lower the cost", () => {
    const acquirer = 78 * M;
    const deltas = [60, 70, 78, 85, 95].map((t) => harmonizationAnnualCostDelta(t * M, acquirer, 6));
    expect(deltas).toEqual([0, 0, 0, 42 * M, 102 * M]);
    for (let i = 1; i < deltas.length; i++) expect(deltas[i]).toBeGreaterThanOrEqual(deltas[i - 1]);
  });

  test("both directions model the harmonized cost at or above each side's current run-rate", () => {
    for (const [target, acquirer, heads] of [
      [85 * M, 78 * M, 12],
      [70 * M, 78 * M, 6],
    ] as const) {
      const floorCost = harmonizedAnnualLaborCost(target, acquirer, heads);
      expect(floorCost).toBeGreaterThanOrEqual(target * heads);
      expect(floorCost).toBeGreaterThanOrEqual(acquirer * heads);
      // ADR-0027 verification: neither direction may fall to the naive-average
      // model (which is what a "harmonization saving" would look like).
      expect(floorCost).toBeGreaterThan(((target + acquirer) / 2) * heads);
      expect(harmonizationAnnualCostDelta(target, acquirer, heads)).toBe(floorCost - acquirer * heads);
    }
  });
});

describe("compMedianGapPct — signed comparison metric, in percentage points", () => {
  test("acquirer higher is positive, target higher is negative, two decimals", () => {
    expect(compMedianGapPct(85 * M, 78 * M)).toBe(-8.97);
    expect(compMedianGapPct(70 * M, 78 * M)).toBe(10.26);
    expect(compMedianGapPct(78 * M, 78 * M)).toBe(0);
  });

  test("a non-positive acquirer median yields zero rather than dividing by zero", () => {
    expect(compMedianGapPct(85 * M, 0)).toBe(0);
  });
});
