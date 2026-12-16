---
title: Evidence-based regional sizing model for S1
status: implemented
date: 2026-12-16
---

# Evidence-based regional sizing model for S1

Add an optional research model input to the existing S1 seed API and MCP tool. Designate a prior global analysis version for qualitative context. Save the result as a new S1 version using the existing seed validation and write workflow. Keep the standard seed body and automated sizing pipeline available.

## World total is the top-level SSOT

The adopted world anchor fixes the 2026 world market size (`anchor.estimate_usd_b`). `global_cagr` and the optional explicit `world_forecast_usd_b` fix the forecast total at `normalization_year` (2030 by default). When both are present they must agree within the relative tolerance; otherwise the build fails with `World forecast total ... does not match global_cagr ...`.

World base total is the single source for segment base shares (`share_pct` must sum to 100) and for regional base totals. World forecast total is the single source for segment forecast totals and for regional forecast totals. Every model build checks both sums and never silently changes a source-confirmed margin to make them fit:

- all-region totals must equal the world totals within the declared relative tolerance (`1e-3`, absolute floor `1e-4 USD B`);
- segment base and forecast totals must equal the world totals the same way;
- when a tolerance-level difference is accepted, the adjustment (before, after, reason) is recorded in `adjustments`, and only within tolerance. A difference above tolerance returns an explicit validation error.

World, regional and segment margins are written to `matrix.sourcedRegionalReconciliation` so API, MCP and UI consumers see the same result and provenance.

## Observation intake and comparability

`geographic_observations` are no longer evidence-only. A linked observation (`model_region_code` present) supplies the regional margin and, when `segment_code` is present, fixes a specific region×segment cross cell.

Before an observation can influence the model, the builder verifies:

- its source exists and is not `excluded`;
- `currency` is USD when supplied (all `*_usd_b` fields are USD billions);
- `market_definition` (or `market_scope` when the explicit field is absent) must normalize to the linked source scope or the adopted anchor scope;
- `segment_code`, when supplied, is a known segment and the observation also names its `model_region_code`;
- `model_region_code` is a known region;
- an observation in a `conflict_group` is not silently selected as a margin; the conflict must be resolved first;
- multiple observations linked to the same region or cell must agree; conflicting values return an explicit error.

Non-2026 observations are converted when a reasonable basis exists. The annual rate is the forecast endpoint pair CAGR, or `reported_cagr` when no endpoint pair exists; when both are present they must agree within 0.5 percentage points per year. Base values are moved to 2026 and forecast values to `normalization_year` with that annual rate. The resulting value is marked `converted_observation` (or `calculated_evidence` for calculated evidence) with the original year in its note. If no rate basis exists, conversion fails explicitly.

## Region margins

Regions with a linked region-level observation use that observation's 2026 base and forecast value (the forecast projected to `normalization_year`). Otherwise fixed regions use source-linked `base_terms` / `forecast_terms` and their implied growth; regions without source terms are model estimates only when no external evidence exists.

Fixed and observed regions are exact. Relative regions without a fixed base fill the positive remainder of the world base total proportionally to their weights; if no such region exists, the residual region absorbs a tolerance-level difference (recorded) or the build fails on a mismatch. The residual region (`residual: true`) absorbs the remaining forecast only when it has no external growth evidence; otherwise its source value is checked against the world remainder.

## Segment margins and fixed cross cells

The adopted anchor supplies segment shares and forecast CAGRs. Their forecast targets must sum to the world forecast SSOT. When `segment_forecast_basis` is present (`sourced_proxy`), segment forecast targets are marked `proxy` and normalized proportionally to the world forecast total; the normalization is recorded in `adjustments`. Without a proxy, a mismatch above tolerance returns `Segment forecasts ... do not match ...`.

A linked observation that names both `model_region_code` and `segment_code` fixes that cross cell's 2026 base and normalized forecast at the observed (or converted) values. Fixed cells are excluded from RAS and subtracted from their row and column margins before balancing. A fixed cell that overdraws its row or column margin returns `Negative residual margin ...`.

## RAS/IPF for unconfirmed cross cells

Only unconfirmed cross cells are estimated. Cell balancing preserves both margins simultaneously:

- Base matrix `B`: row sums equal regional 2026 margins and column sums equal world segment 2026 margins. Initial cells come from `mix_priors` (or world segment shares) and are balanced by alternating row/column scaling (RAS/IPF).
- Forecast matrix `F`: row sums equal regional forecast margins (`base × (1 + region growth)^T`) and column sums equal world segment forecast margins (`segment base × (1 + segment forecast growth)^T`). Initial cells come from regional growth applied to `B`, or from `forecast_mix_priors` when supplied, and are balanced with the same masked RAS.
- Cell CAGR is `(F / B)^(1/T) - 1`. A region's total growth rate is therefore exactly the preserved external/terms rate, and each segment's total growth rate is exactly the preserved segment rate. The previous per-segment `scale` multiplication (which rewrote regional growth) is removed.

`forecast_mix_priors` is the additive extension point for differential cross-cell forecast patterns. Each entry names a segment, share, source, year (must equal `normalization_year`), optional basis and rationale. It seeds the forecast matrix before balancing; margins remain the hard constraints.

## Provenance and reconciliation

Additive matrix field `sourcedRegionalReconciliation` records:

- `world`: base, forecast, CAGR, source key and provenance;
- `regions`: base/forecast sums, deltas, matched flag, and per-region base/forecast/growth provenance;
- `segments`: base/forecast sums, deltas, matched flag, and per-segment share/base/forecast/growth provenance;
- `cells`: every region×segment base, forecast, CAGR, fixed flag and provenance;
- `adjustments`: proxy normalization, residual allocations and within-tolerance adjustments with before/after values and reasons.

`ValueProvenanceKind` distinguishes metadata at value level: `direct_observation`, `converted_observation`, `calculated_evidence`, `source_terms`, `residual_estimate`, `proxy`, `ras_estimate`, and `model_estimate`. `cagrSourceStatus` keeps `sourced_external` for fixed observed cells and `derived` for RAS cells.

## Failure policies

- **Structural zero**: zero margins or zero starting cells are rejected (`Structural zero ...`); no CAGR is fabricated.
- **Negative residual**: fixed cells overdrawing a region or segment margin, or known forecasts exceeding the world forecast, return an explicit negative-residual error.
- **CAGR undefined**: any cell with non-positive base/forecast or non-finite/non-valid CAGR is rejected (`CAGR is undefined ...`).
- **RAS non-convergence**: unbalanced margins, a zero row/column or exceeding 2000 iterations returns an explicit error; no partial matrix is saved.
- **Rounding and tolerance**: comparisons use relative `1e-3` with absolute floor `1e-4 USD B`; within-tolerance adjustments are recorded in `adjustments`; above-tolerance differences fail.

## API, MCP, UI and compatibility

- Seed route response includes `reconciliation`; draft preview includes `reconciliation`; `get_market_analysis` returns the matrix with `sourcedRegionalReconciliation`. MCP descriptions share the same contract.
- The S1 allocation report's `모형 입력과 권역 배분` and the publisher review draft UI display the reconciliation summary, region/segment provenance and adjustment records using the shared `provenanceKind` labels.
- Existing stored versions are never rewritten. `sourcedRegionalReconciliation` is additive; older payloads without it render as before. New model builds use the new calculation.

## Verification

Unit tests cover world/region/segment margin preservation, observation precedence, non-2026 conversion, direct cross-cell fixing, comparability/conflict errors, world and segment mismatch errors, proxy normalization, tolerance adjustments, forecast mix priors, structural zero, negative residual, and legacy-style source-term fixtures. `checkMatrixConsistencyDetailed` and `checkSegmentAxis` must pass on every built matrix.

See [ADR-0232](../adr/0232-s1-evidence-based-regional-sizing.md) and [ADR-0231](../adr/0231-s1-supporting-market-sources.md).
