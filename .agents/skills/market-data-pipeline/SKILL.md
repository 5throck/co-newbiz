---
name: market-data-pipeline
scope: co-newbiz
owner: market-intelligence-agent
lifecycle:
  phase: production
status: active
version: "1.2.0"
last_reviewed: 2026-12-18
description: >
  Implements the market-research and data-source-acquisition activities (S1): sourcing, freshness checking and provenance recording of the market series that feed proxy-chain and market-sizing work, including the default standard evidence-acquisition workflow (ADR-0235) — bounded same-edition publisher-series discovery, observation/conflict/coverage review, supporting-source candidates and external-forecast comparability. Does not estimate demand (systematic-market-sizing) or calibrate chains (proxy-industry-chain).
  Use when: "market data", "data pipeline", "data freshness", "series provenance", "evidence acquisition", "publisher evidence", "supporting source", "market analysis evidence".
metadata:
  triggers:
    - market data
    - data pipeline
    - data freshness
    - series provenance
    - evidence acquisition
    - publisher evidence
    - supporting source
    - market analysis evidence
---

# market-data-pipeline

Owned by `market-intelligence-agent`. Referenced from: `market-research` and `data-source-acquisition` activities in `process/flow.spec.yaml` (S1).

The owning procedure is authoritative for what happens and when; this skill carries only how to do the work and never restates procedure steps.

## Artifact

market data pull log: series, source, as-of date, freshness status and gaps flagged UNKNOWN; for the default S1 acquisition path, the saved publisher evidence run, source ledger, coverage/conflict record, supporting-source candidates and external-forecast comparability record.

## Evidence handoff to S1 sizing

Record every publication considered for the anchor, its source URL, as-of year, market definition, usable values and selection or exclusion reason. Keep separately scoped regional estimates as supporting evidence. Record each signed component and observation year for derived geographic values. Hand the evidence to `systematic-market-sizing` for the S1 model; use its source-based regional sizing method when market revenue, sector shares and projection inputs can be reconciled.

## Default evidence acquisition (ADR-0235)

`standard` is the default evidence path for new S1 analyses and reruns. It orchestrates publisher-series acquisition, observation review, supporting-source candidates/comparability and sourced model drafting around the `systematic-market-sizing` method, then pauses at a consolidated human evidence review. `lightweight` is explicit opt-in with a recorded reason and yields a `limited` version; never present it as standard. Manual `seed_market_analysis` remains an explicit escape hatch (`manual_curated`). Stored versions are immutable; older versions without evidence metadata read as `legacy_unknown`.

### E1 — Acquire same-edition publisher evidence

1. Match the adapter family to the analysis `market_geography`: `global` runs acquire same-edition global publisher series; `domestic` runs acquire Korean/domestic sources and never reuse a global publisher page as a domestic anchor (and vice versa).
2. Start from the primary source's report edition or an analyst-supplied public report URL. Use the existing source policy: public pages only, robots/terms respected, SSRF-safe fetch, no paywall/login bypass, per-publisher budgets, bounded page/depth/retry/time limits, resumable and idempotent runs. Record limits hit and budget state.
3. Persist the version-scoped `s1_publisher_evidence_run` snapshot before review, including adapter id, publisher, edition, geography scope, requested scopes, per-page status, page/table locators, content digest, fetch date and conflict candidates. Repeated identical requests reuse the stored snapshot.
4. Keep coverage states distinct: `evidence_found`, `conflict`/possible conflict, `listed_only` (listed without public values), `unavailable`, `no_public_evidence`, `edition_unconfirmed`, `not_fetched`, restricted, and budget-exhausted/incomplete. Never infer a value; never claim absence from a missing page. Record a missing page or unavailable table per uncovered location only after the bounded search.

### E2 — Preserve observations, conflicts and coverage

Use the publisher-series checklist:

1. Open the publisher's world landing page. Search separately for each same-series regional and country landing page and its end-user or industry tables. Record a missing page or unavailable table for each uncovered location.
2. Record the report code or edition, page URL and table locator, market definition, geography, parent geography, raw label and value, currency/unit multiplier, observation and forecast years, and reported/estimated/forecast status. Normalize values but preserve the original.
3. Compare stated CAGR with the CAGR implied by the endpoints; keep stated and implied rates separate. Preserve conflicting values and competing scopes as review items; never choose one during extraction. Treat aliases/HTML/PDF copies as views of the same observation and keep changed revisions distinguishable by digest/retrieval time.
4. Record calculation operands by observation ID, arithmetic, units, output scope, precision and rationale. Subtract only comparable same-series observations (same edition, time, measure, definition and compatible geography) and count the derived area once; reject parent+child/overlapping aggregation; keep positive residual and aggregate reconciliation explicit. Keep third-party lineage when a page cites another publisher.
5. Count all observations, then count the qualifying, nonoverlapping locations and their covered share. Record which entries are parents, children or derived residuals, plus missing leaves and overlaps. Treat other editions/publishers as comparisons, not substitutes for the adopted edition.

### E3 — Supporting sources and external-forecast comparability

1. Build supporting-source candidates from publisher observations and search evidence (source label/URL, reference year, geography, market scope, metrics with unit/basis, limitations, rationale). Candidates stay in the evidence run/preview; only analyst-confirmed candidates are written through `record_market_supporting_source`. Supporting sources never replace the primary anchor, never trigger an automatic recompute, and enter a new version only when included in the reviewed acquisition.
2. Before any external forecast/reference comparison, record explicit geography, scope, unit and period comparability. Compare numerically only when comparable; record size/CAGR gaps and conflicts as structured review evidence (for example the drone v17 USD 70.96B internal vs USD 111.88B external and 7.30% vs 20.30% CAGR case). Do not average sources and do not silently overwrite the active external reference; changing it remains an explicit analyst action.
3. A non-comparable forecast is reported with its reason, not forced into a numeric gap.

## Reviews, tiers and evidence-preserving rerun

- The consolidated evidence review surface shows the coverage matrix, conflicts/gaps, supporting-source candidates, comparability record and sourced regional model preview. A person approves or rejects the exact draft digest with rationale and evidence-limits acknowledgement when limits remain; publication creates the new version through the seed validation path. Agents prepare drafts and pause at `evidence_review_required`; they never approve or publish.
- The server derives `matrix.evidenceAcquisition` (`mode`, `tier`, `status`, `publisher_evidence_run_id`, `evidence_digest`, `model_digest`, `supporting_source_ids`, `coverage_summary`, `comparability`, `limits`, `budget_state`, `review`, `reasons`). Tiers: `standard` (verified primary + linked publisher run with observations or recorded non-availability + validated sourced model when publisher evidence supports it + supporting-source coverage + comparability), `limited` (grounded primary with missing/partial/rejected artifacts and exact `reasons`/`missing_actions`), `manual_curated`, `legacy_unknown`. Zero grounded primary stops with `data_source_required` and no version increment.
- Standard rerun (`rerun_market_analysis` / `/rerun`, default mode `standard`) reuses and refreshes the prior edition/source ledger, re-checks coverage/conflicts/digests/base version, carries forward approved supporting sources (unchanged vs new candidates), rebuilds the sourced model draft, and requires fresh human approval when the model digest or base changes. Never silently downgrade an evidence-backed version to `legacy_default` / `no_split_anywhere`; an incomplete refresh stays `limited` with reasons and the prior grounded version remains current. Provider quota/config failures and acquisition limits are distinct failure causes preserving the prior version.

## OT security v20 acceptance exemplar

MarketsandMarkets TC8139, global: USD 27.39 billion 2026 baseline, USD 58.94 billion 2031 projection, 16.6% stated CAGR; 23 geographic observations with eight nonoverlapping locations and a 66.86% coverage proxy; 2 supporting sources (Cognitive Market Research APAC; Douglas Insights); 2 publisher evidence runs at base v20; 19 source decisions and 29 distinct URLs. Keep the Canadian CAGR conflict visible; derive APAC excluding China from comparable APAC and China terms of the same series without double-counting China; keep the existing OT v20 `manual_curated` lineage immutable. The same evidence depth is the acceptance target for the default standard workflow.

## Surfaces

- **S1 browser**: new-analysis/rerun evidence mode selector (`standard` default; `lightweight` requires a reason), `publisher evidence` panel, consolidated evidence review summary, `standard` / `limited` / `manual_curated` / `legacy_unknown` badge and missing-action links, `evidence_review_required` status chip, Market Size summary, Allocation `Geographic Evidence`, and the `External data` / `외부 데이터` tab (full source ledger/observations with role, basis and conflict filters).
- **REST/MCP**: `generate_market_sizing_draft`, `get_market_analysis`, `list_market_analyses`, `rerun_market_analysis`, `inspect_market_publisher_series`, `get_market_publisher_evidence`, `draft_market_publisher_model`, `seed_market_analysis`, `record_market_external_reference`, `list_market_supporting_sources`, `record_market_supporting_source`. Proposal/preview tools never publish, approve, or write active references/supporting sources automatically; review decisions are human-only.

## Boundaries

- Output is a proposal; only a person records a decision, gate verdict or waiver. Discovery/drafting never changes an existing analysis version or the active reference.
- State explicitly what could not be verified; silence is never read as approval.
- No LLM recollection as a numeric primary, no cross-publisher averaging, no silent conflict choice, no inferred values for unreadable cells, no global/domestic mixing, no automatic approval or publication.
