// Project percentage display standard (user decision, 2026-12-14) — EVERY
// percentage the product shows carries TWO decimals: a CAGR, a growth rate, a
// region weight, a segment mix, a market share, a gap, a "%p" deviation, a
// calibration rate, a scenario band. `lib/format.ts` owns the number; this file
// pins the helper AND the S1 surfaces that must not drift, so a future tab
// cannot quietly round to another precision.
//
// The same underlying value is deliberately asserted twice — once where it is a
// share (the allocation table) and once where it is a "%p" comparison (the
// region-prior difference column) — because the suffix is the only thing that
// may differ between them.
import { describe, expect, test } from "bun:test";
import { PCT_DECIMALS, PCT_EMPTY, formatPct, pctPoints } from "../../app/web-next/lib/format.ts";

const WEB = "../../app/web-next";

describe("formatPct — one rule, two decimals", () => {
  test("the exported precision is 2 and the empty rendering is an em dash", () => {
    expect(PCT_DECIMALS).toBe(2);
    expect(PCT_EMPTY).toBe("—");
  });

  test("a share-valued number and a CAGR-valued ratio both print two decimals", () => {
    // 16.6667 is already a percentage ("percent" unit); 0.0584 is a fraction.
    expect(formatPct(16.6667, { unit: "percent" })).toBe("16.67%");
    expect(formatPct(0.0584)).toBe("5.84%");
    // The trailing zero is part of the rule — a CAGR never prints "5.8%".
    expect(formatPct(0.05)).toBe("5.00%");
  });

  test("percentage points keep the %p suffix at the same precision", () => {
    expect(pctPoints(3.4, { unit: "percent", signed: true })).toBe("+3.40%p");
    expect(pctPoints(-1.2345, { unit: "percent", signed: true })).toBe("-1.23%p");
    // Same precision, different suffix: the suffix is what distinguishes a
    // difference from a rate, never the decimals.
    for (const v of [0, 0.0584, 16.6667, -3.4]) {
      expect(pctPoints(v, { unit: "percent" })).toBe(formatPct(v, { unit: "percent", suffix: "%p" }));
    }
  });

  test("null, undefined, NaN and Infinity read as the em dash, never as NaN%", () => {
    expect(formatPct(null)).toBe("—");
    expect(formatPct(undefined)).toBe("—");
    expect(formatPct(Number.NaN)).toBe("—");
    expect(formatPct(Number.POSITIVE_INFINITY)).toBe("—");
    expect(pctPoints(null)).toBe("—");
  });

  test("a value that rounds to zero never prints a negative sign or float noise", () => {
    expect(formatPct(-0.00001)).toBe("0.00%");
    // 0.0584 * 100 is 5.839999999999999 in binary floating point.
    expect(formatPct(0.0584)).not.toContain("999");
    expect(formatPct(1 / 3)).toBe("33.33%");
  });

  test("signed comparisons prefix a plus only on positive values", () => {
    expect(formatPct(3.4, { unit: "percent", signed: true })).toBe("+3.40%");
    expect(formatPct(0, { unit: "percent", signed: true })).toBe("0.00%");
    expect(formatPct(-3.4, { unit: "percent", signed: true })).toBe("-3.40%");
  });
});

// ── the S1 surfaces — the reported defect was two tabs disagreeing ──

const { renderToStaticMarkup } = (await import(`${WEB}/node_modules/react-dom/server.js`)) as {
  renderToStaticMarkup: (el: unknown) => string;
};
const { createElement } = (await import(`${WEB}/node_modules/react/index.js`)) as {
  createElement: (type: unknown, props: unknown, ...c: unknown[]) => unknown;
};
const { NextIntlClientProvider } = (await import(`${WEB}/node_modules/next-intl`)) as {
  NextIntlClientProvider: unknown;
};
const ko = (await import(`${WEB}/locales/ko.json`)).default as Record<string, unknown>;
const { RegionTable } = (await import(`${WEB}/components/stages/market/SizingCharts.tsx`)) as {
  RegionTable: unknown;
};
const { growthAxisPct, growthTooltipPct } = (await import(
  `${WEB}/components/stages/market/SizingCharts.growth.tsx`
)) as {
  growthAxisPct: (v: unknown) => string;
  growthTooltipPct: (v: unknown) => string;
};

/** The smallest matrix the allocation table needs: one region, one segment, one prior. */
const MATRIX = {
  industryLabel: "테스트 산업",
  provenance: "frozen-research",
  anchor: {
    sources: [],
    total: 12,
    regionPrior: {
      state: "selected",
      selected: { label: "IRENA 2024", estimate: 12, year: 2024, share: { china: 15.5 } },
      skipped: [],
      pool: { evidenceSources: 1, withSplit: 1, admissible: 1 },
      thresholds: {
        perRegionPp: 5,
        totalVariationPp: 10,
        conflictPp: 10,
        periodYears: 3,
        definitionGapPct: 20,
      },
      asOf: "2026-12-14",
    },
  },
  regions: [
    {
      code: "china",
      label: "중국",
      weight: 16.6667,
      mix: { seg_a: 5.84 },
      adjustment: "",
      priorWeight: 15.5,
      weightDeviationPp: 3.4,
    },
  ],
  segments: [{ code: "seg_a", label: "세그먼트A" }],
  baseline2026: { china: { seg_a: 100 } },
  cagrBase: { china: { seg_a: 0.06 } },
  consistency: { bottomUpCagr: 6, topDownCagr: 6, tolerance: "" },
};

const renderTable = (): string =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "ko", messages: ko, now: new Date(), timeZone: "Asia/Seoul" },
      createElement(RegionTable, { matrix: MATRIX }),
    ),
  );

describe("S1 allocation table and growth chart agree on the same rule", () => {
  test("the allocation table prints weights, mixes and prior values at two decimals", () => {
    const html = renderTable();
    expect(html).toContain("16.67%"); // region weight (share)
    expect(html).toContain("5.84%"); // segment mix (share)
    expect(html).toContain("15.50%"); // external prior (share)
    expect(html).toContain("100.00%"); // allocation total row
    // The same 16.6667 shown as a difference carries "%p" — same digits, other suffix.
    expect(html).toContain("+3.40%p");
  });

  test("the growth chart's axis formatter and tooltip formatter are one function", () => {
    expect(growthAxisPct).toBe(growthTooltipPct);
    expect(growthAxisPct(0.0584)).toBe("5.84%");
    expect(growthTooltipPct(0.0584)).toBe("5.84%");
    expect(growthAxisPct(0.166667)).toBe("16.67%");
    // Axis ticks and tooltips of a percentage chart can never disagree again.
    for (const v of [0, 0.0584, 0.166667, -0.031]) {
      expect(growthAxisPct(v)).toBe(growthTooltipPct(v));
    }
  });

  test("the same value as a share and as a delta keeps each suffix, one precision", () => {
    const html = renderTable();
    expect(html).toContain("16.67%"); // share
    expect(pctPoints(16.6667, { unit: "percent" })).toBe("16.67%p");
    // Neither form may fall back to the source's 16.6667 raw digits.
    expect(html).not.toContain("16.6667");
    expect(pctPoints(16.6667, { unit: "percent" })).not.toContain("16.6667");
  });
});
