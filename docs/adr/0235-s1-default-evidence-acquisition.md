# ADR-0235: Make evidence-based S1 analysis and rerun the default

**Status**: Accepted — implemented 2026-12-17 (migration 0229, pipeline/rerun/seed/review routes, publisher adapters, UI/locale and offline tests). Open policy questions remain recorded in the design record §12
**Date**: 2026-12-17
**Deciders**: Project owner (direction requested 2026-12-17); drafted by platform-lead with market-intelligence-agent; AI review alone cannot accept
**Design of record**: `docs/designs/2026-12-17-s1-default-evidence-acquisition-design.md`
**Related**: ADR-0217 (single-source pinning), ADR-0219 (data-source-required gate), ADR-0220 (S2–S8 S1 reference baseline), ADR-0221 (source horizon and legacy reference retirement), ADR-0223 (external source search and citation verification), ADR-0231 (supporting market sources), ADR-0232 (evidence-based regional sizing), ADR-0233 (publisher-series evidence), ADR-0230 (locale-extensible outputs)

## Context

The default S1 pipeline and its rerun path can complete with a thin evidence set while an analyst-seeded analysis carries much richer external evidence. The live database on 2026-12-17 shows the difference clearly: OT Security v20 has 29 distinct URLs, 19 source decisions, 19 sourced-regional-model sources, 23 geographic observations, 2 supporting sources, 2 publisher-evidence runs and 6 external-reference revisions across a manually curated seed sequence (v10–v20). Drone v17, produced by an ordinary pipeline rerun (29 LLM calls), has 14 URLs, `distinctVerified = 3`, `sourcePinning.state = degraded` (`no_split_anywhere`), no sourced regional model, no supporting sources and no publisher-evidence run. Its external forecast comparison also shows a `+57.7%` size / `+64%p` CAGR gap that remains `[[needs_verification]]`.

The existing building blocks — publisher-series evidence acquisition and review (ADR-0233), sourced regional models (ADR-0232), supporting sources (ADR-0231) and the manual seed route — are implemented as separate, mostly analyst-driven tools. They are not orchestrated by the default pipeline, are not preserved by default reruns, and the publisher-series adapter is still a bounded TC8139 pilot. Completing the OT-style evidence set therefore depends on repeated manual seed calls, and a standard rerun can silently return a legacy-default split.

## Decision

1. **Make standard evidence acquisition the default workflow for new S1 analyses and reruns.** The default path orchestrates: primary-source selection → same-edition publisher-series acquisition → observation/conflict/coverage extraction → supporting-source candidates and external-forecast comparability review → sourced regional model draft → consolidated human evidence review → publication through the existing seed validation path. Manual/agent seeding remains an explicit escape hatch; `lightweight` rerun is opt-in only, carries a reason and is labelled `limited`.
2. **Preserve evidence roles and human authority.** One adopted primary source remains the world anchor; supporting sources and publisher observations never replace or average it. Sourced regional models remain built and validated under ADR-0232; a person reviews the exact digest and acknowledges limits before publication. The pipeline never auto-approves or auto-publishes a standard sourced model.
3. **Add an explicit evidence review state and server-derived evidence tier.** Record `evidenceAcquisition` metadata on every new version (`standard`, `limited`, `manual_curated`; existing versions read as `legacy_unknown`) and persist the pending draft/review state so restarts and reruns resume or surface it. Per-existing `data_source_required` semantics remain for zero qualifying primary sources; a limited result is visible with exact missing actions rather than silently treated as standard.
4. **Make rerun evidence-preserving.** A standard rerun reuses and refreshes the prior edition/source ledger, supporting sources and regional model; it re-checks digests/base version and requires a fresh human approval when the model changes. It must not silently downgrade an evidence-backed version to `legacy_default`/`no_split_anywhere`; the previous grounded version remains current until the new version is approved. Provider/quota failures and acquisition limits are recorded as distinct causes and preserve the prior version.
5. **Close the supporting gaps in the same programme.** Generalize publisher handling beyond the TC8139 pilot; add a domestic Korean source path; stage supporting-source candidates without pre-approval writes; require explicit scope/unit/period comparability for external forecast comparisons; keep source policy, budgets, resumability, audit and observation; localize all new review states/copy; use offline fixtures (TC8139, second global publisher, domestic, drone-like, no-series, conflict/partial, provider failure) for acceptance.
6. **Do not rewrite history.** OT v20 and drone v17 remain immutable; OT manual-curated lineage is preserved and drone v17 is presented as legacy/limited with a standard-evidence rerun action. Existing S1 versions, source retirement and S2–S12 baseline/staleness behavior remain valid; no automatic downstream re-baseline is added.

## Consequences

- New and rerun S1 analyses require more external acquisition steps and may pause at human evidence review before a version is published; the default flow will be more expensive and slower than the current bare pipeline, so bounded budgets, resumability and clear partial states are required.
- Evidence depth becomes comparable across industries instead of depending on an analyst manually seeding a matrix many times; every standard version carries reviewable provenance, coverage/conflict records and a sourced regional model where the publisher supports it.
- The S1 state machine, review UI, rerun API/body and read payloads gain additive review/evidence fields (and potentially a new analysis status/review table); implementation requires migrations and regression coverage. Existing stored versions and readers stay compatible.
- The default switch must be staged behind a flag and canary fixtures; expanding publisher adapters remains subject to source-policy, permissions and retention review.
- A grounded-but-limited result remains possible where no publisher series exists; its visibility, gate treatment and supporting-source minimum remain open decisions in the design record §12 and should not be settled implicitly by code defaults.

## Alternatives rejected

- **Keep manual seeding as the quality path and leave the pipeline unchanged**: preserves the exact gap observed between OT Security v20 and Drone v17 and makes evidence depth depend on operator effort.
- **Automatically average every found source into the matrix**: conflicts with ADR-0217 single-source pinning and ADR-0232; it would hide publisher scope/period differences and risk double counting.
- **Let the pipeline auto-publish sourced models when validation passes**: violates the human evidence-review/publication boundary established by ADR-0233 and the non-negotiable human decision boundary.
- **Make the legacy `seed` route the default UI path**: it is an off-pipeline escape hatch; codifying repeated manual seed calls as the default process reproduces the v10–v20 manual churn.
- **Replace the existing publisher/supporting/model implementations with a new evidence store**: existing tables and validation contracts already carry the required observations, drafts and reviews; the missing piece is orchestration, review state, rerun continuity and broader adapters.

## Verification

Implementation acceptance covers default orchestration and pause-at-review, human digest-bound approval/rejection, tier derivation and legacy reads, publisher/supporting/forecast comparability fixtures, evidence-preserving rerun and protected failures, quota failure classification, queue/stale recovery around the review state, domestic/global separation, ko/en locale parity, audit redaction, and immutable OT/drone stored versions. Implemented verification lives in `tests/unit/s1-default-evidence-acquisition.test.ts`, `tests/unit/s1-evidence-review-route.test.ts` and the existing S1 regression suites; no stored version is rewritten or backfilled.
