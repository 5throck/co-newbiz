---
name: market-data-pipeline
scope: co-newbiz
owner: market-intelligence-agent
lifecycle:
  phase: production
status: active
version: "1.1.4"
last_reviewed: 2026-12-16
description: >
  Implements the market-research activity (S1): sourcing, freshness checking and provenance recording of the market series that feed proxy-chain and market-sizing work. Does not estimate demand (systematic-market-sizing) or calibrate chains (proxy-industry-chain).
  Use when: "market data", "data pipeline", "data freshness", "series provenance".
metadata:
  triggers:
    - market data
    - data pipeline
    - data freshness
    - series provenance
---

# market-data-pipeline

Owned by `market-intelligence-agent`. Referenced from: market-research activity in `process/flow.spec.yaml` (S1).

The owning procedure is authoritative for what happens and when; this skill carries only how to do the work and never restates procedure steps.

## Artifact

market data pull log: series, source, as-of date, freshness status and gaps flagged UNKNOWN.

## Evidence handoff to S1 sizing

Record every publication considered for the anchor, its source URL, as-of year, market definition, usable values and selection or exclusion reason. Keep separately scoped regional estimates as supporting evidence. Record each signed component and observation year for derived geographic values. Hand the evidence to `systematic-market-sizing` for the S1 model; use its source-based regional sizing method when market revenue, sector shares and projection inputs can be reconciled.

### Publisher-series evidence checklist

1. Open the publisher's world landing page. Search separately for each same-series regional and country landing page and its end-user or industry tables. Record a missing page or unavailable table for each uncovered location.
2. Record the report code or edition, page URL and table locator, market definition, geography, parent geography, raw values and units, and observation and forecast years. Compare stated CAGR with the CAGR implied by the endpoints. Preserve and flag conflicts. Keep reports from other publishers for comparison.
3. Count all observations, then count the qualifying, nonoverlapping locations and their covered share. Record which entries are parents, children or derived residuals. Subtract only comparable same-series observations and count the derived area once.

The S1 `Publisher Evidence` panel and the MCP tools `inspect_market_publisher_series`, `get_market_publisher_evidence` and `draft_market_publisher_model` implement this checklist as a bounded MarketsandMarkets TC8139 pilot. Discovery records public excerpts, table excerpts, page/time limits and conflict candidates as a version-scoped run; drafts are digest-bound and require a human decision with rationale and evidence-limits acknowledgement before any publish action. Discovery never changes an existing analysis version or the active reference. In the S1 report, Market Size shows only the adopted anchor summary and Region and Segment shows only key geographic observations; the complete source ledger and observations are in the `External data` / `외부 데이터` tab with role, basis and conflict filters. Use `record_market_supporting_source` and `list_market_supporting_sources` for independently scoped supporting evidence.


## Boundaries

- Output is a proposal; only a person records a decision, gate verdict or waiver.
- State explicitly what could not be verified; silence is never read as approval.
