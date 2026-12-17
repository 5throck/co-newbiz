---
title: "S1 default evidence acquisition — publisher-series, supporting sources and evidence-preserving rerun as the default for analysis and rerun"
status: implemented
spec: 2026-12-17-s1-default-evidence-acquisition-design
date: 2026-12-17
last_updated: 2026-12-17
owner: platform-lead; market-intelligence-agent
domain: technical/s1
lang: en
related: docs/adr/0235-s1-default-evidence-acquisition.md, docs/adr/0217-s1-single-source-pinning.md, docs/adr/0219-s1-data-source-required-gate.md, docs/adr/0220-s2-s8-s1-reference-baseline.md, docs/adr/0221-s1-source-horizon-and-legacy-reference-retirement.md, docs/adr/0223-s1-external-source-search-and-citation-verification.md, docs/adr/0231-s1-supporting-market-sources.md, docs/adr/0232-s1-evidence-based-regional-sizing.md, docs/adr/0233-s1-publisher-series-evidence.md, docs/designs/2026-12-15-s1-search-source-acquisition-design.md, docs/designs/2026-12-16-s1-publisher-series-evidence-design.md, docs/designs/2026-12-16-s1-sourced-regional-model-design.md, docs/designs/2026-12-16-s1-supporting-market-sources-design.md, docs/designs/2026-12-15-s2-s1-version-linkage-design.md, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/s1-publisher-series.ts, app/web-next/lib/s1-publisher-evidence-store.ts, app/web-next/lib/market-sourced-regional-model.ts, app/web-next/lib/market-supporting-source.ts, app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts, app/web-next/app/api/market-overview/analyses/[id]/seed/route.ts, app/web-next/app/api/market-overview/analyses/[id]/search-assist/publisher-series/route.ts, app/web-next/app/api/market-overview/analyses/[id]/search-assist/publisher-series/[runId]/review/route.ts
---

# S1 default evidence acquisition

- **Status**: implemented (2026-12-17). Direction requested by the user; this document is the design record. Implemented in the same change: migration 0229, the generalized publisher adapter registry, default standard evidence orchestration/review/publish, evidence-preserving rerun, evidence tiers/legacy reads, structured external-forecast comparability, staged supporting-source candidates, domestic/global adapter separation, failure classification/audit and offline fixtures. Open policy questions in §12 remain recorded for later governance review where not settled by code defaults.
- **Problem**: S1's default new-analysis and rerun path can complete with a thin source set while an analyst-curated seeded analysis contains substantially richer external evidence. The difference is the workflow path, not a pipeline bug.

## 1. Evidence from the live database (2026-12-17)

| Measure | Drone v17 (`01M72AXET4ZYFKZBNQDMTVCF0N`, 2026-12-17) | OT Security v20 (`01M9TD3GFHV3TAANZBZME4Z3DM`, 2026-12-16) |
|---|---|---|
| Origin of latest version | Automated `rerun` (`market-sizing-pipeline`; 29 LLM calls, v17 completed 12:59 KST) | Manual/agent research matrix seed (`market_sizing_analysis.seed`, v10–v20 repeated curation) |
| Distinct URLs in matrix | 14 | 29 |
| Primary/anchor source | `primarySource` Research and Markets; `anchor.sources` 6 entries (3 excluded `llm_prior_ineligible`, 2 `outranked`, 1 consensus); `distinctVerified = 3` | `sourceDecisions` 19; `sourcedRegionalModel.sources` 19 |
| Source pinning | `state: degraded`, `no_split_anywhere`; region axis `legacy_default`, segment axis `legacy_fallback` | sourced regional model applied; no legacy split fallback |
| Regional observations | none | `geographic_observations` 23; 5 segments × 6 regions |
| Supporting sources | 0 | 2 (Cognitive Market Research APAC; Douglas Insights) |
| Publisher evidence runs | 0 | 2 (`s1_publisher_evidence_run`; base version 20) |
| External reference history | 3 rows (2 superseded, 1 active: Research and Markets global 2030 20.3% / $111.88B, `web_research`) | 6 rows (5 superseded, 1 active: MarketsandMarkets global 2031 16.6% / $58.94B) |
| External forecast comparison | `$70.96B` internal vs `$111.88B` external (`+57.7%`; CAGR 7.30% vs 20.30%, `+64%p`), both marked `[[needs_verification]]` | Publisher series observations and model reconciliation stored beside published values |

The live v17 drone matrix records `sourcePinning.state = degraded` with exactly this gap: the automated rerun found one verifiable primary anchor and excluded LLM priors and outranked candidates, but had no same-edition publisher series, no supporting source, and no regional observation model. The pipeline honestly saved the degraded state; the problem is that the default path does not attempt to acquire the missing evidence.

## 2. Goals and non-goals

### Goals

1. Make the evidence depth demonstrated by OT Security v20 the **default aspiration and default workflow** for both a new S1 analysis and a rerun, for both `global` and `domestic` geographies.
2. Convert the manual sequence (publisher-series discovery → observation review → supporting-source registration → sourced regional model draft → human approval → seed publication) into a **first-class, bounded, resumable default pipeline** with one consolidated human review point instead of repeated manual seed calls.
3. Make rerun **evidence-preserving**: prior evidence artifacts are reused and refreshed instead of silently discarded or replaced by a `legacy_default` / `no_split_anywhere` result.
4. Record evidence depth in the version payload so downstream screens, api/MCP reads and gates can distinguish a standard-evidence version from a limited-evidence version without guessing from URL counts.
5. Preserve the existing single-source, human-approval and REST-only boundaries; no cross-publisher averaging, no fabricated values, no silent fallback.

### Non-goals

- No change to the evidence-role rules in ADR-0217/0231/0232/0233: one adopted primary source; supporting sources are independent evidence, never the anchor; publisher observations remain source-native with conflicts retained; world totals stay the SSOT for the sourced regional model.
- No automatic gate verdict, investment decision or automatic downstream re-baseline of S2–S12 (ADR-0220 rules remain).
- No new external publisher crawling outside the existing source policy (robots.txt, SSRF-safe fetch, domain registry, per-publisher limits). No credential or paywall bypass.
- No automatic publishing of a human-unapproved sourced regional model; the existing digest-bound human review/approval boundary remains.

## 3. Terminology and evidence quality tiers

### 3.1 Evidence artifacts

A standard S1 run composes five artifact classes:

1. **Primary anchor evidence** — existing `primarySource` / `sourceDecisions` / `sourcePinning` rules (ADR-0217, ADR-0223): one adopted primary source with verified quote/lineage and explicit excluded candidates and reasons.
2. **Publisher-series evidence** — a linked `s1_publisher_evidence_run` snapshot (ADR-0233) for the adopted publisher edition: world/regional/country/vertical observations, source-native values, conflicts, coverage states and limits.
3. **Supporting sources** — independent industry-linked records (ADR-0231) with distinct geography, market scope or year; the default run stages candidates for the analyst to confirm; accepted rows keep existing fingerprint/dedup semantics.
4. **Sourced regional model** — an optional but default-targeted `SourcedRegionalModel` input (ADR-0232) built from the primary world anchor and publisher observations, producing `sourcedRegionalReconciliation` and persisted source decisions; it must pass the existing validation/coherence gates before any preview or publication.
5. **External reference and qualitative context** — existing external-reference rows/conflict checks, regulatory/competitive/demand-pipeline source URLs, and explicit `[[needs_verification]]` notes where an item remains unverified.

### 3.2 Evidence tiers (payload field `matrix.evidenceAcquisition.tier`)

| Tier | Definition | When saved |
|---|---|---|
| `standard` | Meets the configured standard evidence bar: verified primary + linked publisher-series run with observations or explicit non-availability records for requested scopes + sourced regional model built and validated when the publisher provides the needed world/regional evidence + supporting-source coverage (accepted rows or recorded exhausted candidate review) + comparability review recorded. | After human evidence review/approval of the exact draft digest (new default path). |
| `limited` | Grounded primary exists, but one or more standard acquisitions are unavailable, exhausted or rejected; the version records every missing/partial artifact and the reason (for example `no_publisher_series`, `publisher_pages_restricted`, `budget_exhausted`, `no_sourced_model_input`, `supporting_sources_none`). | Allowed only with explicit limited-mode acknowledgement; default flows should surface the missing actions instead of silently returning to legacy behavior. |
| `manual_curated` | Version created through the existing manual/agent seed path with an explicit externally researched matrix (for example OT v20). Preserved as lineage; not produced by the default pipeline. | Manual `seed` publication. |
| `blocked` (not a saved tier) | No qualifying primary source. Existing `data_source_required` behavior: no version, failure record, no version increment. | Existing path. |

The tier is **derived server-side** from stored run/evidence records and the validated model, never accepted as a client-supplied label. `sourcePinning.state` remains a separate description of split/coherence pinning; a `limited` tier does not become `grounded` by merely saving it.

### 3.3 Geography policy

- `global` runs acquire same-edition global publisher series and geographic pages under the existing source policy.
- `domestic` runs acquire Korean/domestic sources per ADR-0217 (Korean market data only); they never reuse a global publisher page as a domestic anchor. Korean official/industry sources and domestic publisher series are a first-class adapter family (initially limited to sources with permitted public tables; absent tables are recorded as `not_available`, never fabricated).
- A run has exactly one geography (`market_geography`); evidence acquisition never mixes domestic and global pages in one matrix.

## 4. Default analysis workflow (target)

Existing S1 steps 1–8 and their prompts/validators remain. The default pipeline adds an evidence-acquisition stage after primary-source selection and before final version assembly:

1. **E0 — Scope and primary anchor (existing).** Validate declared geography, resolve source candidates, pin one primary source, retain decision reasons and search diagnostics. If zero qualifying candidates: stop with existing `data_source_required`.
2. **E1 — Same-edition publisher-series acquisition.** Automatically start the bounded publisher-series discovery from the primary source's report edition (or an analyst-supplied report URL) using a generalized adapter interface. Persist a `s1_publisher_evidence_run` snapshot before review. Enforce existing URL/source policy, page/time/retry/per-publisher budgets, continuation and idempotent dedupe. Record coverage states per requested scope: verified evidence, conflict, listed-without-values, restricted, unavailable, absent-in-reviewed-materials, incomplete/budget-exhausted.
3. **E2 — Observations, conflicts and coverage review.** Extract source-native observations/calculation operands using the existing strict schemas; keep conflicting values as review items, never choose one during extraction. No automatic model use of an unresolved conflict.
4. **E3 — Supporting-source candidates and external forecast comparability.** Build structured candidate records from publisher observations and search evidence (source label/URL, reference year, geography, market scope, metrics with unit/basis, limitations). Candidates remain in the evidence run/preview; only analyst-confirmed candidates are written through the existing supporting-source route. When comparing an external forecast/reference with the adopted anchor, record scope/unit/period comparability and the numeric gap (for example the drone v17 `$70.96B` vs `$111.88B`, 7.30% vs 20.30% case) as explicit conflict evidence, not inferred prose; do not auto-supersede the active external reference.
5. **E4 — Sourced regional model draft.** Build the sourced regional model from the adopted world anchor and compatible publisher observations using the existing ADR-0232 builder and reconciliation checks. Store a digest-bound draft (`s1_publisher_evidence_draft`) with preview and limitations. On conflicts, gaps, unsupported proxy/fallback normalization or missing scope, require explicit human acknowledgement; do not silently downgrade to legacy default splits.
6. **E5 — Consolidated human evidence review and publish.** Present one review surface combining the primary source/pinning, publisher coverage matrix, conflicts/gaps, supporting-source candidates and regional model preview. An authorised analyst reviews and either approves the exact draft digest (with `acknowledge_evidence_limits` when limits remain) or rejects/requests more acquisition. **Approval records the human decision; publication creates the new version**, reusing the existing seed validation/coherence path and linking the run/digest/supporting source IDs. The default pipeline never auto-approves or auto-publishes a sourced model.

If a publisher series or regional model cannot be acquired for a grounded primary, the run records the partial evidence and enters the review path as `limited` (with the exact missing-action list); it must not silently return the legacy thin rerun as if it were the default standard. The policy question of whether a `limited` result may be saved without a second explicit acknowledgement or must block the screening gate is in §13.

## 5. Default rerun workflow and evidence preservation

1. **Default mode**. `POST /api/market-overview/analyses/{id}/rerun` defaults to `evidence_mode = "standard"`; callers may explicitly request `"lightweight"` with a reason, which is recorded as `limited` in the new version and is not the default. Existing clients that omit the field get the standard flow once the rollout flag is enabled.
2. **Evidence reuse and refresh**. When the prior grounded version has a linked publisher evidence run/model/supporting sources, the standard rerun:
   - reuses the prior edition/source ledger as a starting point;
   - refreshes same-edition pages and re-checks coverage, conflicts, digests and base version (reusing the existing `base_version_no` guard; stale base versions require re-acquisition);
   - carries forward approved supporting sources and marks unchanged vs new candidates;
   - rebuilds the sourced regional model draft against the refreshed observations and world anchor;
   - if the resulting model digest/base changes, requires a fresh human approval; only an unchanged approved model may reuse its prior approval record with the new evidence run linked.
3. **No silent downgrade**. A standard rerun of a version with `sourcedRegionalModel`/publisher evidence must not publish a `legacy_default` / `no_split_anywhere` matrix as its successful result. If refresh is incomplete, it remains `limited` with explicit reasons; the prior version stays the latest grounded version until a new one is approved.
4. **Protected rerun and failures**. The existing protected rerun behavior stays: prior status/completed version are untouched while a rerun runs; a failure records the error and leaves the previous version current. LLM/provider quota/configuration failures and evidence-acquisition limits are distinct error categories; no automatic fallback to an earlier degraded mode. Child/linked queue behavior remains serial; cancelling dependents on a root rerun remains as today.
5. **Downstream baseline**. New S1 versions continue through ADR-0220 staleness/banners; evidence refresh does not auto-rebase S2–S8 or rewrite the downstream baseline. The evidence tier and review state are visible in S1 reads and companion APIs so downstream users can see whether the baseline is standard or limited.

## 6. State machine and schema implications

The default review checkpoint requires explicit persisted state so that a queued/session restart does not lose the draft and a human decision is auditable.

- **Analysis status**: add an analysis state for a completed acquisition awaiting human evidence review (working name `evidence_review_required`) or an equivalent additive review-state field; existing `in_progress` / `pending` / `completed` / `data_source_required` semantics stay. For a protected rerun, `status` remains `completed` with `rerun_in_progress = 1` and the review state records the pending draft; the old version remains latest until publish.
- **Review link**: persist the active `s1_publisher_evidence_draft` reference (or a dedicated review record) on the analysis/review row so reopening the screen resumes the exact digest; decision remains append-only on the draft and audited (`s1_publisher_evidence.review`, plus the publish audit).
- **Evidence metadata**: every new version payload carries `evidenceAcquisition`:
  `{mode, tier, status, publisher_evidence_run_id, evidence_digest, model_digest, supporting_source_ids, coverage_summary, comparability, limits, budget_state, review:{decision, decided_by, decided_at, reason, base_version_no}, reasons[]}`
  with canonical enums/prose refs; older versions without the field remain readable and are treated as `legacy_unknown` on read (no rewrite).
- **Migrations**: expected additive columns/indexes or a small review table; if `market_sizing_analysis.status` CHECK is extended, use the repository's reversible table-rebuild pattern. Exact SQL is an implementation-phase deliverable; no migration is made by this design document. Existing `s1_publisher_evidence_run`, `s1_publisher_evidence_draft`, `market_supporting_source` and `market_external_reference` tables are reused; no duplicate evidence store is created.
- **Queue/active-run compatibility**: stale-run recovery, `markActiveRun`, queue cancellation and protected rerun must recognize the new review state so a process restart does not orphan a pending review (it must resume or surface the draft, not reset it to `data_source_required`).

## 7. API, MCP, UI and locale surface

- **REST**: existing publisher-series run/review routes, supporting-source routes, seed route and rerun route are extended with the ordered evidence flow; review decision remains human-only (existing PATCH `review` semantics, exact digest required; publication is a separate analyst action or a single explicit “approve and publish” action defined in implementation). `GET /analyses/:id` exposes `evidenceAcquisition` summary, review status and `awaiting_evidence_review` without exposing raw fetched text beyond existing whitelist rules. No raw publisher text or credentials in logs/audit.
- **MCP**: shared REST routes keep MCP parity; read tools expose evidence tier/review status and existing `draft_market_publisher_model`/`get_market_publisher_evidence` remain. Agent callers may request acquisition but cannot approve or publish (human-only review/publication; existing `propose_*` boundary unchanged).
- **UI (S1 report)**: show the four/default acquisition stages and progress, a consolidated evidence review panel (edition coverage matrix, conflicts/gaps, supporting-source candidates, regional model preview/reconciliation, limitations), a clear `standard` / `limited` badge with missing-action links, and a rerun mode selector defaulting to standard (`lightweight` requires a reason and carries a visible label). Legacy versions without evidence metadata show a `legacy / limited` notice and a “standard evidence rerun” action; no stored version is rewritten.
- **Locale**: every new status, reason, badge, button and report note uses catalog keys with ko/en parity and locale-resolved prose; raw enum codes never leak to the UI/MCP (ADR-0230 conventions). New prose-bearing paths follow the existing `localized_content` source-write path and deterministic code catalog rules.

## 8. External forecast, conflict and source-role safeguards

- **No averaging**: the world total and global growth come from one adopted primary source; publisher observations constrain regional/segment splits through the ADR-0232 model, not by averaging publisher totals. Conflicting publisher observations stay visible as conflicts with source/scope/period labels.
- **Comparability before comparison**: compare external forecast/reference figures only after checking scope (asset/product definition), geography, unit/currency, base/forecast year and nominal basis; record the check as explicit data. The drone v17 example (`$70.96B` vs `$111.88B`, 7.30% vs 20.30%) must surface as a comparable-or-not review with gap evidence rather than free-text rationale only.
- **Supporting source roles**: supporting sources never replace the primary anchor, do not trigger an automatic recompute on registration, and only enter a new version when the analyst includes them in the reviewed acquisition (existing ADR-0231 semantics).
- **External reference mutation**: the default pipeline does not silently overwrite the active external reference. Web-research references recorded by the pipeline are labelled with their provenance and compared/flagged; changing the active calibration reference remains the existing explicit analyst action.
- **Finish/no-answer honesty**: `restricted`, `unavailable`, `listed without values`, `evidence absent after searching`, and `budget exhausted` are distinct coverage states. Never infer a value; never claim absence from a missing page; never use LLM recollection as a numeric primary.

## 9. Guardrails, cost, failure and observability

- **Budgets and bounds**: reusable publisher series design bounds (pages, depth, retries, elapsed time, per-publisher rate/requests); defaults are configurable per environment and recorded in the run snapshot. Acquisition is resumable/idempotent and repeats reuse snapshots/digests; budget exhaustion yields a partial `limited` result, not an endless run or a silently full result.
- **Failure taxonomy**: distinguish provider quota/config error (e.g., HTTP 429 credits exhausted — no auto-degrade), publisher restricted/unavailable, extraction/parse failure, schema/conflict rejection, unsupported geography/scope, human rejection, and budget/time exhaustion. Provider failures preserve the prior protected version and report the actual cause; no fabricated fallback.
- **Async progress**: the standard pipeline stays asynchronous (existing background execution/queue); progress stage and summary counters are queryable; the previously implemented MCP job contract can wrap acquisition for remote callers without holding one request open.
- **Audit/observability**: append audit events for evidence acquisition start/complete/partial, publisher run creation/dedupe, supporting-source candidate acceptance, review decision, publish/reject and budget exhaustion; audit carries ids/counts/digests, never raw keys or fetched full text. Track stage latency, token/call counts, candidate/observation/conflict counts, partial rate and tier distribution.
- **Retention/security**: publisher snapshots and excerpts follow the existing retention/source policy; the long-term snapshot retention and provider-permission terms remain an explicit design-review decision before broadening adapters beyond the pilot. SSRF/robots/domain registry enforcement is unchanged.

## 10. Migration, rollout and the OT/drone cases

1. **Existing versions are immutable.** OT v20 and drone v17 are not rewritten or retrospectively relabelled. OT v10–v20 remains `manual_curated` lineage and the reference exemplar. Drone v17 reads as `legacy_unknown` (or `limited` on read by explicit rule) with a visible “standard evidence rerun” action.
2. **Rollout phases** (implementation pending; feature flag until canary passes):
   - **P1 — Orchestration foundation**: generalize the publisher-series adapter interface; orchestrate E0–E5 in the default pipeline for one canary geography/publisher (TC8139 fixture first), add review state/draft link and consolidated review UI; keep default switch behind `S1_DEFAULT_EVIDENCE_ACQUISITION` (off initially).
   - **P2 — Supporting/comparability and rerun**: supporting-source candidate proposals, external forecast comparability/conflict review, evidence-preserving standard rerun (default mode once enabled), and “standard evidence rerun” CTA for legacy thin versions.
   - **P3 — Broaden adapters and default switch**: add a second global publisher family and a Korean domestic adapter family with public tables/permissions verified; turn the flag on by default for new analyses and standard reruns after canary acceptance on OT-like and drone-like fixtures; monitor budgets/failure rates.
   - **P4 — Follow-up migration aids**: dry-run batch queue of standard evidence reruns (no automatic execution; each requires normal review/approval); optional report comparing legacy thin analyses.
3. **Canary acceptance**: replay of the TC8139 fixture reproduces OT-like world + regional observations, conflict/coverage matrix, sourced model reconciliation and review record without live-network CI; a second fixture (drone-like/UAV publisher with regional pages) reaches `standard` with multiple observations; a no-series fixture cleanly yields `limited` + exact missing actions; a failing LLM/quota fixture preserves the prior version and records the provider error; domestic fixture never uses global pages.

## 11. Additional gaps folded into this design

These are required alongside the core default workflow:

1. **Generalize the TC8139 pilot**: the current publisher-series adapter is a bounded TC8139 pilot; cross-publisher edition resolution, additional publisher adapters, broader table extraction and cross-publisher scope reconciliation are follow-on work that must land before the standard tier can be promised universally.
2. **Domestic geography path**: existing sourced-model seed review is global-only (`global` check); standard domestic K-S1 evidence acquisition needs a separate Korean source adapter/policy and its own fixture; it must not be treated as a global publisher variant.
3. **Supporting-source candidate state**: existing supporting-source POST writes immediately and triggers no recomputation. The default pipeline needs a reviewable candidate list in the evidence run (no pre-approval write to active evidence) and accepted-source linking at publish; no schema shortcut that silently seeds supporting sources.
4. **Rerun evidence continuity**: rerun currently has no evidence-refresh semantics beyond re-running the pipeline; add prior-run/source reuse, base-version check, digest re-approval and a no-silent-downgrade rule so OT-style versions do not collapse to `legacy_default` on the next rerun.
5. **External forecast comparability gap**: observed drone v17 shows a `+57.7%` size / `+64%p` CAGR gap against its web external reference; add explicit scope/unit/period comparability checks and structured conflict evidence instead of only free-text note.
6. **Quota/credit and failure classification**: standard acquisition increases LLM/search calls; the provider 429 credit exhaustion case must remain a distinct failure category with clear remediation text, no automatic degraded publish, and prior-version preservation.
7. **Evidence metadata and downstream visibility**: add server-derived `evidenceAcquisition.tier` and review state to reads and version payload; `legacy_unknown` must be explicit so existing thin analyses are not mistaken for standard evidence.
8. **Audit, observability and budget accounting**: include stage/run/review/publish events, latency, counts, partial/budget-exhausted outcomes and source URLs/digests only where allowed (never secrets or raw fetched text).
9. **Localization/accessibility**: all new review labels, reasons, badges, missing-action lists and report notes must be ko/en catalog keys with locale-resolved prose; no Korean/enum literals in code paths (ADR-0230), and accessible status labels must not rely on colour alone.
10. **Review/publish semantics conflict**: existing publisher design states discovery/proposals do not trigger rerun/publish automatically and human approval remains distinct; the default workflow must preserve that boundary while still orchestrating the steps, i.e., automation prepares and pauses, the human approves, and publication is an explicit recorded action (or a single explicit approve-and-publish action). Manual `seed` remains an escape hatch, not the default.
11. **Retention and provider permissions**: long-term snapshot/excerpt retention, publisher terms and per-publisher request budgets remain open review items before widening adapters beyond the pilot.
12. **Migration/backfill safety**: no automatic bulk re-analysis of existing industries; dry-run-first queueing only, with OT/drone used as fixtures and manual-curated/legacy versions preserved.
13. **Testing/acceptance**: add offline fixtures for TC8139, a second global publisher, a domestic Korean source and thin/no-series/conflict/partial cases; assert generated S1 versions/reconciliation/pins, human-only review gate, rerun preservation, no live network in CI, locale parity and existing S1/S2–S12 regression behavior.

## 12. Open decisions for the design review

1. **Limited-result policy**: may a grounded `limited` version be saved with an explicit analyst acknowledgement (current proposal), or must standard evidence missing block version publication at Screening? (Recommend the explicit-acknowledgement path in P1, then measure and revisit gate policy separately.)
2. **Minimum standard bar**: whether supporting-source count is a hard numeric threshold (OT has 2; recommended: require attempted/candidate review and at least 1 accepted independent source or a recorded exhausted review, not an arbitrary universal count) and whether a sourced regional model is required whenever the primary publisher exposes any regional table.
3. **Review/publish UX**: one consolidated “approve and publish” human action versus separate approval and publish actions (preserve digest-bound audit in either case).
4. **Default switch timing**: flag default off during P1–P2, then on by default for new analyses and reruns in P3 after canary acceptance; whether an explicit lightweight opt-out remains available indefinitely with reason/label.
5. **Retention**: snapshot/excerpt retention period and provider terms for expanded publisher adapters.
6. **Existing thin analyses**: mark them `legacy_unknown` / `limited` on read without rewriting; whether to offer automated dry-run batch queue in P4 (recommended: yes, human-triggered only).

### Implementation update 2026-12-17 (post-live-check)

- LLM provider transport timeout default raised from 60 s to 120 s per attempt (`CO_NEWBIZ_LLM_TIMEOUT_MS` override, 1,000–600,000 ms); timeout failures now report the budget (`LLM request timed out after N ms`) instead of the generic transport message. This follows a live drone re-analysis failure at step 2 (`anchor_sources` timed out twice at 60 s; prior version preserved).
- Protected rerun failure now cancels pending dependents added while that rerun was in flight (`queue.rerun_failed`), and `claimNextPendingDependent` refuses a root that is `completed` but carries an `error_message` (failed protected rerun) — preventing recovery from starting linked analyses against a failed rerun.

## 13. Relationships to existing decisions

- ADR-0217 / ADR-0219 / ADR-0221: one primary source, external-grounding requirement, period/geography rules stay unchanged; this design adds default supporting/publisher evidence around them.
- ADR-0231 / ADR-0232 / ADR-0233: supporting sources, sourced regional model and publisher-series concepts are reused rather than replaced; this design makes their orchestration the default and specifies the human review/publish consolidation, evidence tiers, domestic path, rerun refresh and visibility gaps. Existing design decisions that proposals do not auto-trigger rerun/publish remain true outside the default orchestrated pipeline; inside the default pipeline, proposals create a pending review state and only an explicit human approval publishes.
- ADR-0220: S2–S8 baseline continues to point at one canonical S1 version and retains staleness/banner behavior; no auto-rebase on evidence refresh.
- ADR-0223: search/security/retention policies are inherited; standardized extraction/observations are constrained by the existing source policy.

## 14. Verification (target)

Implementation must add unit/integration tests covering: default standard workflow orchestration and pause-at-review state; exact-digest human approval and rejection; publish validation equality with existing seed path; standard/limited/manual_curated tier derivation and read exposure; legacy/disconnected payload rendering; publisher evidence coverage/conflict/partial extraction fixtures; supporting-source candidate confirmation and no pre-approval write; external forecast comparability conflict; evidence-preserving rerun reuse/refresh/downgrade prevention/protected failure; provider quota failure classification; queue/stale-recovery behavior around the review state; domestic-vs-global source separation; ko/en catalog parity; audit event payload redaction; and no live-network dependency in CI.
