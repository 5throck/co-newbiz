import { expect, test } from "bun:test";

import {
  buildSourcedRegionalMatrix,
  sourcedRegionalModelSchema,
} from "../../app/web-next/lib/market-sourced-regional-model.ts";
import {
  checkMatrixConsistencyDetailed,
  checkSegmentAxis,
  type SizingMatrix,
} from "../../app/web-next/lib/market-sizing.ts";

const context = {
  industryLabel: "OT Security",
  chainGrade: { grade: "C", statisticalHops: 0 },
  chainDirection: { position: "mid", relatedIndustries: [] },
  qualitative: { opportunityFactors: [], riskFactors: [] },
} as unknown as SizingMatrix;

const source = (key: string, disposition: "adopted" | "comparison" | "excluded", amount?: number) => ({
  key,
  label: key,
  url: `https://example.com/${key}`,
  disposition,
  scope: "Published market scope",
  reason: "Selection rationale",
  ...(amount === undefined ? {} : { estimate_usd_b: amount, estimate_year: 2026 }),
});
const term = (source_key: string, usd_b: number, year: number, operation: "add" | "subtract" = "add") => ({
  source_key,
  year,
  usd_b,
  operation,
});
const region = (code: string, base: number, end: number) => ({
  code,
  label: code,
  allocation: "relative" as const,
  forecast_year: 2031,
  rationale: "Published endpoints",
  base_terms: [term(code, base, 2026)],
  forecast_terms: [term(code, end, 2031)],
});

function fixture() {
  return {
    base_version_no: 14,
    anchor_source_key: "global",
    global_cagr: 0.135,
    sources: [
      source("global", "adopted", 19.9),
      ...["regional_world", "apac", "china", "north_america", "europe", "latin_america"].map((key) =>
        source(key, "comparison"),
      ),
      source("cognitive", "comparison"),
      source("douglas", "excluded"),
    ],
    segments: [
      ["energy_utilities", 28, 0.131],
      ["manufacturing", 26, 0.141],
      ["oil_gas", 14, 0.111],
      ["transportation", 12, 0.141],
      ["water", 8, 0.151],
      ["healthcare_other", 12, 0.141],
    ].map(([code, share_pct, forecast_cagr]) => ({
      code: String(code),
      label: String(code),
      share_pct: Number(share_pct),
      forecast_cagr: Number(forecast_cagr),
    })),
    regions: [
      {
        ...region("apac_ex_china", 0, 0),
        allocation: "fixed",
        base_terms: [term("apac", 5.7778, 2026), term("china", 1.7129, 2026, "subtract")],
        forecast_terms: [term("apac", 13.2326, 2031), term("china", 3.433, 2031, "subtract")],
      },
      region("china", 1.7129, 3.433),
      region("north_america", 7.6004, 15.6383),
      region("europe", 6.653, 13.978),
      region("latin_america", 2.2841, 4.7874),
      {
        ...region("mea_unallocated", 0, 0),
        residual: true,
        base_terms: [
          term("regional_world", 27.39, 2026),
          term("apac", 5.7778, 2026, "subtract"),
          term("north_america", 7.6004, 2026, "subtract"),
          term("europe", 6.653, 2026, "subtract"),
          term("latin_america", 2.2841, 2026, "subtract"),
        ],
        forecast_terms: [
          term("regional_world", 58.94, 2031),
          term("apac", 13.2326, 2031, "subtract"),
          term("north_america", 15.6383, 2031, "subtract"),
          term("europe", 13.978, 2031, "subtract"),
          term("latin_america", 4.7874, 2031, "subtract"),
        ],
      },
    ],
  };
}

test("source-based S1 sizing preserves the anchor, every segment projection and the source ledger", () => {
  const input = sourcedRegionalModelSchema.parse(fixture());
  const result = buildSourcedRegionalMatrix(input, context);
  if ("error" in result) throw new Error(result.error);
  const { matrix } = result;

  expect(checkMatrixConsistencyDetailed(matrix).violations).toEqual([]);
  expect(checkSegmentAxis(matrix)).toEqual([]);
  expect(matrix.anchor.total).toBe(19.9);
  expect(matrix.anchor.sourceDecisions).toEqual(input.sources);
  expect(matrix.anchor.sources.map(({ label }) => label)).toEqual(["global"]);
  expect(matrix.sourcedRegionalModel).toEqual(input);
  const regionalTotal = Object.values(matrix.baseline2026.apac_ex_china).reduce((sum, x) => sum + x, 0);
  expect(regionalTotal).toBeCloseTo(4.0649, 10);
  expect(matrix.cagrBase.apac_ex_china.energy_utilities).toBeCloseTo(0.155265859, 7);
  for (const { code, share_pct, forecast_cagr } of input.segments) {
    const baseline = matrix.regions.reduce((sum, r) => sum + matrix.baseline2026[r.code][code], 0);
    const projected = matrix.regions.reduce(
      (sum, r) => sum + matrix.baseline2026[r.code][code] * (1 + matrix.cagrBase[r.code][code]) ** 4,
      0,
    );
    const globalBaseline = (19.9 * share_pct) / 100;
    expect(baseline).toBeCloseTo(globalBaseline, 10);
    expect(projected).toBeCloseTo(globalBaseline * (1 + forecast_cagr) ** 4, 10);
  }
});

test("reject mixed evidence years, excluded evidence, and missing residuals", () => {
  const mixedYears = sourcedRegionalModelSchema.parse(fixture());
  mixedYears.regions[0].forecast_terms[0].year = 2030;
  expect(buildSourcedRegionalMatrix(mixedYears, context)).toEqual({
    error: "Regional source terms must match their base or forecast year.",
  });
  const excluded = sourcedRegionalModelSchema.parse(fixture());
  excluded.regions[0].base_terms[0].source_key = "douglas";
  expect(buildSourcedRegionalMatrix(excluded, context)).toEqual({
    error: "Regional terms must reference known sources that were not excluded.",
  });
  const missingResidual = sourcedRegionalModelSchema.parse(fixture());
  missingResidual.regions.at(-1)!.residual = false;
  expect(buildSourcedRegionalMatrix(missingResidual, context)).toEqual({
    error: "Provide exactly one relative residual region for explicitly unallocated geography.",
  });
});

test("regional sector priors vary the mix while conserving regional and worldwide segment totals", () => {
  const input = sourcedRegionalModelSchema.parse(fixture());
  const china = input.regions.find((r) => r.code === "china");
  if (!china) throw new Error("Missing China fixture");
  china.mix_priors = [
    {
      segment_code: "manufacturing",
      share_pct: 35,
      source_key: "china",
      year: 2026,
      basis: "derived",
      rationale: "Chinese manufacturing amount divided by country total.",
    },
  ];
  const result = buildSourcedRegionalMatrix(input, context);
  if ("error" in result) throw new Error(result.error);
  const { matrix } = result;
  expect(checkMatrixConsistencyDetailed(matrix).violations).toEqual([]);
  expect(matrix.sourcedRegionalModel?.regions.find((r) => r.code === "china")?.mix_priors).toEqual(china.mix_priors);
  const actual = matrix.regions.find((region) => region.code === "china")?.mix.manufacturing ?? 0;
  expect(actual).toBeGreaterThan(26);
  expect(actual).toBeLessThan(35);
  for (const region of matrix.regions) {
    const regionalSum = Object.values(matrix.baseline2026[region.code]).reduce((sum, cell) => sum + cell, 0);
    expect(regionalSum).toBeCloseTo((19.9 * region.weight) / 100, 10);
  }
  for (const { code, share_pct, forecast_cagr } of input.segments) {
    const baseline = matrix.regions.reduce((sum, r) => sum + matrix.baseline2026[r.code][code], 0);
    const projected = matrix.regions.reduce(
      (sum, r) => sum + matrix.baseline2026[r.code][code] * (1 + matrix.cagrBase[r.code][code]) ** 4,
      0,
    );
    const globalBaseline = (19.9 * share_pct) / 100;
    expect(baseline).toBeCloseTo(globalBaseline, 9);
    expect(projected).toBeCloseTo(globalBaseline * (1 + forecast_cagr) ** 4, 9);
  }
});

test("native 2031 normalization conserves forecasts and keeps conflicting comparisons out of model arithmetic", () => {
  const raw = fixture();
  const observation = {
    id: "thai_overview",
    source_key: "apac",
    geography: "Thailand",
    market_scope: "National OT security",
    basis: "reported",
    base_year: 2026,
    base_usd_b: 0.8,
    forecast_year: 2031,
    forecast_usd_b: 1.5,
    reported_cagr: 0.16,
    cagr_period_start: 2026,
    cagr_period_end: 2031,
    conflict_group: "thai_source_figures",
  };
  const input = sourcedRegionalModelSchema.parse({
    ...raw,
    normalization_year: 2031,
    segment_forecast_basis: { kind: "sourced_proxy", source_keys: ["apac"], rationale: "Regional sample proxy." },
    geographic_observations: [observation, { ...observation, id: "thai_vertical", base_usd_b: 1 }],
  });
  const result = buildSourcedRegionalMatrix(input, context);
  if ("error" in result) throw new Error(result.error);
  const { matrix } = result;
  expect(matrix.sourcedRegionalModel?.geographic_observations).toEqual(input.geographic_observations);
  expect(matrix.regions.find((r) => r.code === "thai_overview")).toBeUndefined();
  expect(matrix.consistency.tolerance).toBe("Regional sample proxy.");
  expect(checkMatrixConsistencyDetailed(matrix).violations).toEqual([]);
  for (const { code, share_pct, forecast_cagr } of input.segments) {
    const projected = matrix.regions.reduce(
      (sum, r) => sum + matrix.baseline2026[r.code][code] * (1 + matrix.cagrBase[r.code][code]) ** 5,
      0,
    );
    expect(projected).toBeCloseTo(((19.9 * share_pct) / 100) * (1 + forecast_cagr) ** 5, 9);
  }
  expect(
    sourcedRegionalModelSchema.safeParse({
      ...input,
      geographic_observations: [{ ...observation, cagr_period_end: 2025 }],
    }).success,
  ).toBe(false);
});
