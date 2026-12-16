---
lang: en
status: Accepted
date: 2026-12-16
---

# ADR-0232: Constrain evidence-based S1 regional sizing to one world anchor

## Context

An analyst may have a coherent published world estimate and separate regional evidence with differing scopes. Averaging the estimates would obscure what each publisher measures and could produce regional totals that disagree with the world forecast.

## Decision

Allow an optional evidence-based regional model through the existing authenticated S1 seed workflow. Save each model as a new sizing version. Exactly one adopted world source supplies the base market amount, world segment shares and forecasts. Retain all considered sources, their dispositions, scope and reasoning in the version snapshot. Supporting evidence registered under ADR-0231 may be linked without changing the active external reference.

Fix region amounts only where source-linked arithmetic supports them. Allocate the remainder proportionally to sourced relative bases and require an explicit residual region. Use same-scope regional endpoint pairs to derive growth priors. Normalize terminal regional estimates within each segment to preserve its world forecast. The resulting regional and cell growth rates are model estimates. Support the publisher's native forecast endpoint with 2030 as the compatibility default. A declared, source-linked sector sample can supply proxy global sector targets where the publisher has not disclosed them.

Preserve source-native geographic figures alongside the model. Record the publisher, geography, market scope, years and original reported rate. Label derived rates and amounts and display competing publisher values as linked conflicts. Display model amounts beside source observations only when the source scope maps to the modeled geography.

## Consequences

Readers can inspect the source ledger and regional calculations for each saved version. The automated sizing and single-source reference workflows retain their own rules under ADR-0217 and ADR-0219. The model rejects incomplete or inconsistent evidence before saving.

[Implementation design](../designs/2026-12-16-s1-sourced-regional-model-design.md)

## Amendment (2026-12-16): world SSOT, regional evidence precedence and bidirectional margin-preserving RAS

The original decision let per-segment normalization override regional growth priors and stored `geographic_observations` as evidence only. The owner approved the following replacement rules:

1. **World SSOT.** The adopted world anchor's 2026 size and the world forecast total (`global_cagr` or explicit `world_forecast_usd_b` at `normalization_year`) are the top-level totals. Regional and segment base/forecast sums must reconcile to them; mismatches above the declared tolerance return explicit validation errors, and within-tolerance adjustments are recorded with their reason.
2. **Observation comparability.** Linked observations are used only after checking source eligibility, market definition/scope comparability, region and segment linkage, currency (USD), base/forecast years and forecast-period consistency. Conflict-group observations must be resolved before use.
3. **Non-2026 conversion.** Observations with another base or forecast year may be converted to the model horizon when a CAGR or endpoint-pair rate provides a reasonable basis; converted values record their origin.
4. **Value-level provenance.** Direct observations, converted observations, calculated evidence, source terms, residual estimates, proxy inputs, RAS-estimated cells and model estimates are distinguished per value in `matrix.sourcedRegionalReconciliation`.
5. **Evidence preservation.** Source-confirmed values are not silently adjusted. Above-tolerance differences fail; within-tolerance differences record whether and why an adjustment was made.
6. **RAS scope.** Iterative proportional fitting estimates only unconfirmed cross cells. Directly observed region×segment cells are fixed and the remaining matrix is balanced against residual margins.
7. **Forecast mix priors.** `forecast_mix_priors` is an additive extension point to seed differential cross-cell forecast patterns without relaxing regional or segment margins.
8. **Failure policies.** Structural zero margins/cells, negative residuals, undefined CAGRs and RAS non-convergence are explicit errors; tolerance and rounding behavior is recorded.
9. **Consistent exposure.** Reconciliation and provenance are returned by API and MCP responses and displayed in the S1 allocation report and publisher review preview.
10. **Version preservation.** Existing stored versions are unchanged; the new calculation applies only to newly built models.

The resulting regional and segment growth rates are preserved margins; only unconfirmed cross-cell values are model estimates.
