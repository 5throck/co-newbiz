---
lang: en
status: Accepted (2026-12-15, design approved by the user; implemented 2026-12-15)
date: 2026-12-15
---

# ADR-0221: S1 source period horizon (+5 forward / −4 backward) and retirement of legacy incomplete external references — no backfill, explicit supersede and rerun

- Status: Accepted (2026-12-15, design approved by the user; implemented 2026-12-15)
- Date: 2026-12-15
- Deciders: workspace owner (human decision, design approval); New Business Review Lead (PM, ADR approval)
- Reviewers: quant-methodologist (period window, anchor projection); data-architect (reference rows, no backfill); platform-lead (API/UI contract)
- Design of record: `docs/designs/2026-12-15-s1-reference-horizon-legacy-retirement-design.md` (spec `2026-12-15-s1-reference-horizon-legacy-retirement-design`, implemented 2026-12-15); decision record `DEC-20261215-03`
- Related: ADR-0005 (immutable snapshots), ADR-0012 (audit append-only), ADR-0014 (migration discipline), ADR-0212 (S1 consistency), ADR-0217 (S1 single-source pinning — **amended by this ADR's period-window decision D-10/H-P10 supersession**), ADR-0219 (external data-source required gate — composes with this block), ADR-0222 (rerun geography flow)
- ADR trigger: external data-source eligibility rule change (reference candidate period window and legacy-record retirement policy); no DB schema change or migration — reuses existing `market_external_reference` and `market_sizing_run_failure` objects. PR #1190 (merge `43f46e97`), PR #1191 (merge `0b90d536`; fix `7b417c25`, DEC-20261215-04 adds the rerun confirmation/audit UI and total-label change that also amends the reference behaviour). Decision record `DEC-20261215-03`; companion `DEC-20261215-04` for the rerun geography side.

## Context

The single-source pinning design (ADR-0217 / D-10, H-P10) used one symmetric window `|y_P − 2026| ≤ 4` around 2026. A real rerun of `데이터센터 비상전원 시험서비스` was blocked with `reference_incomplete` because its active recorded reference (DataM Intelligence, `mer-6i3x394wmxfpgytz`, `target_year=2035`, `external_size_b=14.73`, `external_cagr_pct=11.0`, `captured_from='user'`, `base_year NULL`, `base_size_b NULL`, `market_geography NULL`) resolves its candidate basis year to `target_year=2035`, which is 9 years from 2026. The row also lacks the base year, base size and market geography required by the later ADR-0217 decisions, so it cannot be a valid anchor even if the period window were widened. The owner approved the two policies proposed for that blocker: split the horizon into forward +5 / backward −4 years, and retire legacy incomplete references instead of backfilling them. A one-click UI action was approved for the explicit human step.

The request also exposed an asymmetry: forward projections are the usual case and five years cover 2027–2031 (2031 requires the candidate's own CAGR), while 2026 is the anchor year and backward observations need only four years (2022–2025). One constant could not express that. Legacy rows missing structural fields must not be guessed or silently ignored, and completed versions must remain untouched.

## Decision

The design holds the detail and `DEC-20261215-03` records D-1–D-10. This record states the decisions at ADR level: **amends ADR-0217 decision 2 (period eligibility H-P10) and its associated D-10 uniform window**, and establishes the legacy-reference retirement contract.

1. **Split period horizon (D-1/D-2).** From the 2026 anchor, forward projection is allowed at most **+5 years** (2027–2031 inclusive; 2031 is allowed only when the candidate's own CAGR exists, otherwise `reverse_projection_impossible` as before) and backward projection at most **−4 years** (2022–2025 inclusive); 2026 is uncapped. `PERIOD_WINDOW_YEARS = 4` is replaced by `PERIOD_FORWARD_YEARS = 5` and `PERIOD_BACKWARD_YEARS = 4` with one shared horizon helper used by `resolveAnchor2026`, select-primary-source H-P10 and `deriveReferenceView`. Out-of-range stays `period_too_far` with direction/limit detail. The horizon applies to every primary candidate including recorded references (candidate basis year is `base_year` when present, otherwise `target_year`), but it **does not cap a recorded reference's future `target_year` forecast comparison** (`futureSizes`, coherence gate target year and `externalForecast` remain uncapped — a 2035 forecast comparison still works).
2. **Legacy incomplete reference definition (D-3).** An active `market_external_reference` row is legacy incomplete when it is missing a finite `base_year`, a finite positive `base_size_b`, or `market_geography` in `domestic|global`. Pure helpers `isLegacyIncompleteReference` / `legacyIncompleteReferenceFields` live in `app/web-next/lib/market-pinning.ts` and return the missing field list.
3. **No backfill, fail-closed (D-4/D-5).** A legacy incomplete reference is never inferred, backfilled or silently ignored. It is ineligible as a candidate before candidate construction in the pipeline, which records one `market_sizing_run_failure` row with code `reference_legacy_incomplete`, detail (`geography`, `referenceId`, `referenceLabel`, `missingFields`) and `error_message` starting with `출처 고정 차단(reference_legacy_incomplete)`. The rerun route pre-blocks with HTTP **409 `reference_legacy_incomplete`** and the same detail before cancelling dependents or changing state. The existing `reference_conflict` waiver (subject key = reference id or label) waives the block for that run only while excluding the reference from candidates and constraints, recorded in `appliedWaivers`; the waiver row itself is not modified or backfilled. ADR-0219's `data_source_required` gate composes after this pre-block.
4. **Retirement uses the existing supersede contract (D-6).** Retirement happens only through the existing `DELETE /api/market-overview/industry/[industryId]/external-reference` with `{id}` in the body: record-preserving `superseded_at`, audit `market_external_reference.supersede` on first supersede, idempotent repeat calls, no physical delete, completed analysis versions untouched.
5. **Explicit one-click UI, never auto-supersede (D-7/D-9).** On a rerun attempt whose active reference is legacy incomplete (pre-check via the existing GET external-reference endpoint) or on an error state whose `error_message` carries `reference_legacy_incomplete`, the UI shows a clear alert and the button **`레거시 참조 폐기 후 재분석`** (`LegacyReferenceAlertDialog`, focus on title, Escape/cancel writes nothing). Only an explicit human click supersedes (DELETE, with busy/error handling) and then continues the normal rerun flow — including the geography step (ADR-0222), never bypassing it. There is no silent automatic supersede. All single-item rerun entry points route the alert consistently through the shared modal (ADR-0222 D-9).
6. **Minimal API contract (D-8).** No new endpoint. `ExternalReferenceView` gains `legacy_incomplete: boolean` and `missing_fields: Array<"base_year" | "base_size_b" | "market_geography">`; when legacy incomplete, `primaryEligible=false` and `reason="reference_legacy_incomplete"` take priority over period/coherence diagnostics. GET/PUT/DELETE return the view; list errors already expose `error_message` and `industry_id`; `LEGACY_REFERENCE_FAILURE_CODE` is a shared constant. ko/en strings are added for the alert, button and failure code.
7. **Post-deploy operation is an operational step (D-10).** After deployment the DataM legacy reference is superseded (UI click or DELETE) and the affected analysis is re-run; this is not a migration. No analyst/tooling auto-supersedes existing references.

## Alternatives considered

- **Keep one symmetric ±5 constant allowing 2021.** Rejected: backward distance is asymmetric because 2026 is the anchor and the owner approved forward +5 only; backward stays −4.
- **Keep 2035 allowed as a candidate year.** Rejected: it is far outside the projection window and the DataM row also lacks base size and geography; allowing it would fabricate an anchor.
- **Silently ignore or infer/backfill missing `base_year`, `base_size_b` or `market_geography`.** Rejected: inference would create an ungrounded anchor and a silent ignore hides the data defect.
- **Auto-supersede legacy references on rerun.** Rejected: supersede is a human decision with an audit; the UI requires an explicit click.
- **Add a new legacy-reference endpoint or dedicated API.** Rejected: existing GET/PUT/DELETE plus additive view fields suffice.
- **Cap a reference's future `target_year` forecast comparison.** Rejected: the horizon constrains the candidate's basis year, not the published forecast target year.
- **Block a legacy incomplete reference with no waiver path.** Rejected: the existing `reference_conflict` waiver is an explicit human record; treating it consistently avoids a second waiver scope.

## Consequences

- **2027–2031 forward candidates are accepted when they carry their own CAGR, and 2022–2025 backward candidates remain accepted.** The 2031 boundary without a CAGR fails as `reverse_projection_impossible`; out-of-range stays `period_too_far` with explicit direction/limit text.
- **A legacy incomplete reference blocks a rerun loudly instead of silently producing a fabricated anchor.** The user sees the reference label, the missing fields and the deliberate retirement action; a waiver can still carry the run explicitly.
- **Retirement is record-preserving and idempotent.** Completed versions and the reference row remain for audit; only `superseded_at` is stamped and the first supersede is audited.
- **No schema change.** Migration set unchanged; `schema.prisma` untouched. Existing failure store `market_sizing_run_failure` carries the new code.
- **Composes with ADR-0219.** The legacy reference pre-block runs before `data_source_required`; after retirement or waiver, the external-grounding gate decides from grounded candidates.
- **Preview/UX consistency.** Every single rerun entry point shows the same retirement alert and then the rerun geography step; no path bypasses the geography confirmation.

## Acceptance record

- Approver: the workspace owner (user), 2026-12-15 ("as recommended" — approving both policies and the one-click UI for the DataM reference blocker); recorded in `DEC-20261215-03`.
- Basis: owner approval of the design. This record does not claim that the approver reviewed this ADR text separately.
- Wording: the agent drafted this record from the approved design and decision record; Alternatives and Consequences elaborate them.
- Implementation status: **implemented (2026-12-15).** PR #1190 (merge `43f46e97`; DEC-20261215-03): period horizon split, legacy incomplete predicate, pipeline fail-closed, rerun pre-block 409, external-reference view fields, `LegacyReferenceAlertDialog`/`SupersedeReferenceButton` one-click flow, tests `tests/unit/s1-legacy-reference-retirement.test.ts`, `tests/unit/s1-legacy-reference-retirement-ui.test.ts` and updated pinning suites. PR #1191 (merge `0b90d536`; fix `7b417c25`, DEC-20261215-04) adds the always-open rerun geography step with scope-change reason/confirmation/audit and the region-total label change (recorded in ADR-0222).
- Implementation record: design §1–§7; modules `market-pinning.ts`, `market-calibration.ts`, `market-sizing-pipeline.ts`, `market-failure.ts`, rerun route and external-reference route; UI `LegacyReferenceAlertDialog.tsx`, `SupersedeReferenceButton.tsx`, `IndustryTable.tsx`; CHANGELOG entry 2026-12-15; PR #1190/#1191.
