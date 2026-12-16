import { z } from "zod";

import type { SizingMatrix } from "./market-sizing.ts";

const key = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,63}$/)
  .refine((value) => value !== "constructor" && value !== "prototype");
const label = z.string().trim().min(1).max(300);
const note = z.string().trim().min(1).max(2000);
const usd = z.number().finite().positive().max(1e9);
const cagr = z.number().finite().gt(-1).lte(3);
const year = z.number().int().min(1900).max(2100);

const sourceSchema = z
  .strictObject({
    key,
    label,
    url: z
      .string()
      .trim()
      .max(2048)
      .url()
      .regex(/^https?:\/\//i),
    disposition: z.enum(["adopted", "comparison", "excluded"]),
    scope: note,
    reason: note,
    estimate_usd_b: usd.optional(),
    estimate_year: year.optional(),
    supporting_source_id: z.string().trim().min(1).max(120).optional(),
  })
  .refine((s) => (s.estimate_usd_b === undefined) === (s.estimate_year === undefined), {
    message: "A stated estimate and its year must be entered together.",
  });

const term = z.strictObject({ source_key: key, year, usd_b: usd, operation: z.enum(["add", "subtract"]) });

const mixPrior = z.strictObject({
  segment_code: key,
  share_pct: z.number().finite().positive().lt(100),
  source_key: key,
  year: z.literal(2026),
  basis: z.enum(["reported", "derived"]).optional(),
  rationale: note,
});

const geographicObservation = z
  .strictObject({
    id: key,
    source_key: key,
    geography: label,
    market_scope: note,
    basis: z.enum(["reported", "calculated"]),
    base_year: year,
    base_usd_b: usd,
    reported_base_share_pct: z.number().finite().min(0).max(100).optional(),
    forecast_year: year.optional(),
    forecast_usd_b: usd.optional(),
    reported_cagr: cagr.optional(),
    cagr_period_start: year.optional(),
    cagr_period_end: year.optional(),
    conflict_group: key.optional(),
    model_region_code: key.optional(),
    note: note.optional(),
  })
  .superRefine((value, ctx) => {
    if (
      (value.forecast_year === undefined) !== (value.forecast_usd_b === undefined) ||
      (value.forecast_year !== undefined && value.forecast_year <= value.base_year)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["forecast_year"],
        message: "Forecast amount requires a year after the base year.",
      });
    }
    if (
      (value.cagr_period_start === undefined) !== (value.cagr_period_end === undefined) ||
      (value.cagr_period_start !== undefined &&
        (value.reported_cagr === undefined ||
          value.cagr_period_end === undefined ||
          value.cagr_period_end <= value.cagr_period_start))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["cagr_period_end"],
        message: "A stated CAGR period requires both years in ascending order and the stated rate.",
      });
    }
    if (value.basis === "calculated" && !value.note) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "A calculated observation needs its calculation." });
    }
  });

export const sourcedRegionalModelSchema = z.strictObject({
  base_version_no: z.number().int().positive(),
  publisher_evidence_run_id: z
    .string()
    .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/)
    .optional(),
  anchor_source_key: key,
  global_cagr: cagr,
  normalization_year: year.gt(2026).optional(),
  segment_forecast_basis: z
    .strictObject({
      kind: z.literal("sourced_proxy"),
      source_keys: z.array(key).min(1).max(30),
      rationale: note,
    })
    .optional(),
  sources: z.array(sourceSchema).min(1).max(100),
  geographic_observations: z.array(geographicObservation).min(1).max(250).optional(),
  segments: z
    .array(
      z.strictObject({
        code: key,
        label,
        share_pct: z.number().finite().positive().max(100),
        forecast_cagr: cagr,
      }),
    )
    .min(2)
    .max(30),
  regions: z
    .array(
      z.strictObject({
        code: key,
        label,
        allocation: z.enum(["fixed", "relative"]),
        residual: z.boolean().optional(),
        scope_countries: z
          .array(
            z
              .string()
              .trim()
              .regex(/^[A-Z]{2}$/),
          )
          .min(1)
          .max(250)
          .optional(),
        base_terms: z.array(term).min(1).max(30),
        forecast_terms: z.array(term).min(1).max(30),
        forecast_year: year.gt(2026),
        mix_priors: z.array(mixPrior).min(1).max(30).optional(),
        rationale: note,
      }),
    )
    .min(2)
    .max(30),
});

export type SourcedRegionalModel = z.infer<typeof sourcedRegionalModelSchema>;
export type MarketSourceDecision = z.infer<typeof sourceSchema>;

function signedAmount(terms: SourcedRegionalModel["regions"][number]["base_terms"]): number {
  return terms.reduce((sum, t) => sum + (t.operation === "add" ? t.usd_b : -t.usd_b), 0);
}

function ratioPower(forecast: number, base: number, years: number, periods: number) {
  return (forecast / base) ** (periods / years);
}

function distinct(values: string[]) {
  return new Set(values).size === values.length;
}

function balanceMix(initial: number[][], rows: number[], columns: number[]) {
  const tolerance = 1e-11;
  for (let iteration = 0; iteration < 1000; iteration++) {
    for (let column = 0; column < columns.length; column++) {
      const sum = initial.reduce((total, row) => total + row[column], 0);
      const scale = columns[column] / sum;
      for (const row of initial) row[column] *= scale;
    }
    for (let row = 0; row < rows.length; row++) {
      const sum = initial[row].reduce((total, cell) => total + cell, 0);
      const scale = rows[row] / sum;
      for (let column = 0; column < columns.length; column++) initial[row][column] *= scale;
    }
    if (
      columns.every(
        (target, column) => Math.abs(initial.reduce((total, row) => total + row[column], 0) / target - 1) < tolerance,
      )
    )
      return true;
  }
  return false;
}

export function buildSourcedRegionalMatrix(
  input: SourcedRegionalModel,
  base: SizingMatrix,
): { matrix: SizingMatrix } | { error: string } {
  const { sources, segments, regions } = input;
  const anchor = sources.find((s) => s.key === input.anchor_source_key);
  if (
    !anchor ||
    anchor.disposition !== "adopted" ||
    anchor.estimate_year !== 2026 ||
    anchor.estimate_usd_b === undefined ||
    sources.filter((s) => s.disposition === "adopted").length !== 1
  )
    return { error: "Provide exactly one adopted world anchor with its 2026 USD billion estimate." };

  if (
    !distinct(sources.map(({ key }) => key)) ||
    !distinct(segments.map(({ code }) => code)) ||
    !distinct(regions.map(({ code }) => code))
  ) {
    return { error: "Source keys, segment codes and region codes must be unique within each list." };
  }
  if (regions.some(({ code }) => code === "worldwide"))
    return { error: "The regional model cannot include a worldwide allocation row." };
  if (
    regions.filter(({ residual, allocation }) => residual && allocation === "relative").length !== 1 ||
    regions.some(({ residual, allocation }) => residual && allocation === "fixed")
  ) {
    return { error: "Provide exactly one relative residual region for explicitly unallocated geography." };
  }
  const declaredCountries = regions.flatMap(({ scope_countries }) => scope_countries ?? []);
  if (!distinct(declaredCountries)) return { error: "Regional scopes overlap or repeat a declared country." };
  if (regions.some((r) => r.residual && r.scope_countries)) {
    return { error: "The unallocated residual must not claim named countries." };
  }
  const shareTotal = segments.reduce((sum, s) => sum + s.share_pct, 0);
  if (Math.abs(shareTotal - 100) > 0.001) return { error: "Published world segment shares must sum to 100 percent." };

  if (
    regions.some(
      (r) => r.base_terms.some((t) => t.year !== 2026) || r.forecast_terms.some((t) => t.year !== r.forecast_year),
    )
  ) {
    return { error: "Regional source terms must match their base or forecast year." };
  }

  const sourceByKey = new Map(sources.map((s) => [s.key, s]));
  if (
    regions.some((r) =>
      [...r.base_terms, ...r.forecast_terms].some(
        (t) => !sourceByKey.has(t.source_key) || sourceByKey.get(t.source_key)?.disposition === "excluded",
      ),
    )
  )
    return { error: "Regional terms must reference known sources that were not excluded." };

  const globalShares = segments.map((segment) => segment.share_pct / shareTotal);
  const segmentCodes = new Set(segments.map((segment) => segment.code));
  const initialShares = [];
  for (const region of regions) {
    const priors = region.mix_priors ?? [];
    if (
      !distinct(priors.map((prior) => prior.segment_code)) ||
      priors.some(
        (prior) =>
          !segmentCodes.has(prior.segment_code) ||
          !sourceByKey.has(prior.source_key) ||
          sourceByKey.get(prior.source_key)?.disposition === "excluded",
      )
    ) {
      return { error: "Regional mix priors must name distinct known segments and sources that were not excluded." };
    }
    const supplied = new Map(priors.map((prior) => [prior.segment_code, prior.share_pct / 100]));
    const suppliedTotal = priors.reduce((sum, prior) => sum + prior.share_pct / 100, 0);
    const fallbackShare = segments.reduce(
      (sum, segment, index) => sum + (supplied.has(segment.code) ? 0 : globalShares[index]),
      0,
    );
    if ((fallbackShare > 0 && suppliedTotal >= 1) || (fallbackShare === 0 && Math.abs(suppliedTotal - 1) > 1e-5)) {
      return { error: "Regional mix priors must leave a positive share for unmatched segments or cover the full row." };
    }
    initialShares.push(
      segments.map(
        (segment, index) => supplied.get(segment.code) ?? (globalShares[index] * (1 - suppliedTotal)) / fallbackShare,
      ),
    );
  }

  const observations = input.geographic_observations ?? [];
  const regionCodes = new Set(regions.map((r) => r.code));
  if (
    !distinct(observations.map((observation) => observation.id)) ||
    observations.some(
      (observation) =>
        !sourceByKey.has(observation.source_key) ||
        (observation.model_region_code && !regionCodes.has(observation.model_region_code)),
    )
  ) {
    return { error: "Geographic observations need unique IDs and known source and region links." };
  }

  const forecastBasis = input.segment_forecast_basis;
  if (
    forecastBasis &&
    (!distinct(forecastBasis.source_keys) ||
      forecastBasis.source_keys.some(
        (sourceKey) => !sourceByKey.has(sourceKey) || sourceByKey.get(sourceKey)?.disposition === "excluded",
      ))
  ) {
    return { error: "Segment forecast proxy must identify distinct sources that were not excluded." };
  }
  const normalizationYear = input.normalization_year ?? 2030;
  const periods = normalizationYear - 2026;

  const endpoints = regions.map((r) => ({
    ...r,
    start: signedAmount(r.base_terms),
    end: signedAmount(r.forecast_terms),
  }));
  if (endpoints.some(({ start, end }) => start <= 0 || end <= 0)) {
    return { error: "Every regional endpoint must be a positive amount after its signed source calculation." };
  }
  const total = anchor.estimate_usd_b;
  const fixed = endpoints.filter((r) => r.allocation === "fixed").reduce((sum, r) => sum + r.start, 0);
  const relative = endpoints.filter((r) => r.allocation === "relative").reduce((sum, r) => sum + r.start, 0);
  if (fixed >= total || relative <= 0)
    return { error: "Fixed allocations must leave a positive remainder for relative regions." };
  const allocation = endpoints.map((r) => ({
    ...r,
    base: r.allocation === "fixed" ? r.start : ((total - fixed) * r.start) / relative,
    growthFactor: ratioPower(r.end, r.start, r.forecast_year - 2026, periods),
  }));

  const globalTargets = globalShares.map((share) => total * share);
  const regionalBases = allocation.map((r) => r.base);
  const modeledMix = allocation.some((region) => region.mix_priors?.length);
  const baselineCells = initialShares.map((shares, row) => shares.map((share) => share * regionalBases[row]));
  if (modeledMix && !balanceMix(baselineCells, regionalBases, globalTargets)) {
    return { error: "Regional segment mix could not be balanced to the source totals." };
  }

  const baseline2026: SizingMatrix["baseline2026"] = {};
  const cagrBase: SizingMatrix["cagrBase"] = {};
  const cagrSourceStatus: NonNullable<SizingMatrix["cagrSourceStatus"]> = {};
  for (const [row, region] of allocation.entries()) {
    baseline2026[region.code] = Object.fromEntries(
      segments.map((segment, column) => [segment.code, baselineCells[row][column]]),
    );
    cagrBase[region.code] = {};
    cagrSourceStatus[region.code] = {};
  }

  let world2030 = 0;
  for (const [column, segment] of segments.entries()) {
    const target = globalTargets[column] * (1 + segment.forecast_cagr) ** periods;
    const beforeScale = allocation.reduce((sum, r, row) => sum + baselineCells[row][column] * r.growthFactor, 0);
    const scale = target / beforeScale;
    for (const [row, region] of allocation.entries()) {
      const rate = (region.growthFactor * scale) ** (1 / periods) - 1;
      cagrBase[region.code][segment.code] = rate;
      world2030 += baselineCells[row][column] * (1 + rate) ** 4;
      cagrSourceStatus[region.code][segment.code] = "derived";
    }
  }

  const matrixRegions = allocation.map((r, row) => ({
    code: r.code,
    label: r.label,
    weight: (r.base / total) * 100,
    mix: Object.fromEntries(
      segments.map((segment, column) => [segment.code, (baselineCells[row][column] / r.base) * 100]),
    ),
    adjustment: r.rationale,
  }));
  const matrixSegments = segments.map(({ code, label: segmentLabel }) => ({ code, label: segmentLabel }));
  return {
    matrix: {
      industryLabel: base.industryLabel,
      provenance: "llm-estimate",
      marketGeography: "global",
      anchor: {
        total,
        sources: [
          {
            label: anchor.label,
            estimate: total,
            year: 2026,
            sourceUrl: anchor.url,
            status: "consensus",
            note: anchor.reason,
          },
        ],
        sourceDecisions: sources,
      },
      sourcedRegionalModel: input,
      segments: matrixSegments,
      segmentAxis: {
        basis: "research",
        derivation: "curated",
        researchSources: sources
          .filter((source) => source.key === anchor.key || forecastBasis?.source_keys.includes(source.key))
          .map((source) => ({ label: source.label, url: source.url, kind: "web_research" })),
      },
      regions: matrixRegions,
      baseline2026,
      cagrBase,
      cagrSourceStatus,
      chainGrade: base.chainGrade,
      chainDirection: base.chainDirection,
      competitive: base.competitive,
      qualitative: base.qualitative,
      demandPipeline: base.demandPipeline,
      regulatoryComparison: base.regulatoryComparison,
      sectionScopes: base.sectionScopes,
      crossValidation: [],
      consistency: {
        bottomUpCagr: ((world2030 / total) ** 0.25 - 1) * 100,
        topDownCagr: input.global_cagr * 100,
        bottomUpCagrBasis: "single",
        topDownCagrBasis: "stated",
        ...(forecastBasis ? {} : { toleranceKind: "same_source" as const }),
        tolerance: forecastBasis
          ? forecastBasis.rationale
          : "Global segment targets come from the anchor source. Modeled regional growth is normalized to those targets.",
        source: { label: anchor.label, url: anchor.url, origin: "web_research" },
      },
      limitations: [
        modeledMix
          ? "Reported and derived regional segment priors guide allocation. Unspecified inputs fall back to the global mix proxy. Balancing adjusts both to preserve regional and global totals."
          : "Regional amounts and growth are modeled using the stated source terms. World segment shares are applied as a proxy in every region.",
        "The balanced regional segment cells conserve global totals. They are not independently measured regional shares or growth rates.",
        ...(forecastBasis ? [forecastBasis.rationale] : []),
        "Competitive, value-chain, regulatory and demand context is carried over from the specified analysis version.",
      ],
      scope: {
        regions: matrixRegions.map(({ code }) => code),
        segments: matrixSegments.map(({ code }) => code),
        unit_basis: "usd_b_year",
      },
    },
  };
}
