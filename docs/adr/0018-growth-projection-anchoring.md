# ADR-0018: Growth projection anchoring

**Status**: Accepted
**Date**: 2026-08-20
**Deciders**: financial-analyst, quant-methodologist

## Context

Growth forecasts derived from proxy-chain industry growth and peer benchmarks can silently drift into hockey-stick territory without an explicit anchor back to historical or peer distributions.

## Decision

Every derived growth assumption carries an `anchor_ref` pointing to its source data. A forecast landing outside the top 10% of the historical/peer distribution triggers an automatic base-rate warning rather than passing silently.

## Consequences

This converts optimism bias from a qualitative risk into a mechanically checkable one (verification step 7, design §12).

## Implementation note (2026-12-09) — p90 comparison at assumption write

The machine-checkable half of this ADR now exists (ticket T-20261209-005):

- `db/lib/growth-base-rate.ts` compares a growth value against the sourced
  p90 of a reference class from `base_rate` (ADR-0187 D2). The comparison is
  made at assumption write in `recordAssumption` (`db/lib/assumption.ts`) and
  the S8 parameter session surfaces it as `warnings[]` on
  `POST /api/projects/{id}/business-case/params`.
- A value above p90 returns an advisory `base_rate_warning` carrying `p50`,
  `p90`, `source`, `verified_on` and the reference class. The write is never
  blocked and the warning is named in the `assumption_set` audit target.
- The reference class is supplied by the caller (`reference_class_key`, the
  same explicit key `GET /api/base-rates` takes). No project ->
  reference-class binding exists in the schema, and inventing one would
  fabricate the basis; with no class, or no sourced row, the check is
  `not_available` rather than a defaulted p50 — never a silent pass.
- The risk-officer sign-off half of
  `greenfield-fs__growth_projection_outside_top_decile_without_risk_officer_signoff`
  remains inert exactly as ADR-0060 classed it (the decile basis + the
  sign-off variable are still open). This note implements the advisory
  warning only; it does not arm that kill criterion.
