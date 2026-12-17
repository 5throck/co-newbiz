# Project Documentation

Index of `docs/` — the governance documents, engineering specifications, and
operational records of the co-newbiz system. Files are organized into topic
subfolders; four files with code dependencies stay at the `docs/` top level
(`context.md`, `phase-definitions.md`, `process-flow.md`,
`skill-graph.{md,json,overrides.json}` — see the note at the bottom).
For project identity and standards start at
[`context.md`](context.md); variant-specific configuration lives in
[`co-newbiz.context.md`](co-newbiz.context.md).

## Topic Folders

| Folder | Contents |
|--------|----------|
| [`architecture/`](architecture/) | Engineering contracts — SRS, API spec, OpenAPI, DB schema, UI spec, MCP integration (repo stdio server + npm distribution: npmjs.com primary, GitHub Packages secondary) |
| [`governance/`](governance/) | Process and governance operations — process map, RACI, RAG framework, ops cadence, traceability |
| [`security/`](security/) | Security model, baseline, and policy |
| [`design-system/`](design-system/) | Design guide and the design philosophy/tokens/components/screens/accessibility pages |
| [`dd/`](dd/) | Due-diligence methodology — overview, domain guides, findings rules, waivers, valuation bridge, best practices |
| [`planning/`](planning/) | Dev plan, transition plan, web implementation plan, pilot research, and implementation status/history ([`co-newbiz-implementation-history.md`](planning/co-newbiz-implementation-history.md) — status and history only; principles live in [`co-newbiz.context.md`](co-newbiz.context.md)) |
| [`guidelines/`](guidelines/) | Recommended-tier practice guides — expert interviews, proxy-chain hop classification |
| [`adr/`](adr/) | Architecture Decision Records — index in `adr/README.md`, mirrored into [memory/MEMORY.md](../memory/MEMORY.md) |
| [`audits/`](audits/) | Readiness and compliance audit reports |
| [`decisions/`](decisions/) | Dated decision records (threshold approvals, vocabularies, agenda packs) |
| [`designs/`](designs/) | Design documents of record for major work rounds |
| [`lifecycle/`](lifecycle/) | Agent/skill/script governance records (one per agent under `agents/`) |
| [`manuals/`](manuals/) | Three-audience user guides — business / admin / operations — plus the MCP user guide (`mcp-user-guide.md`) and MCP admin guide (`mcp-admin-guide.md`), each with a Korean counterpart (`*_ko.md`). The Korean counterparts are polished through Humanize KR (2026-11-19 batch); the in-app wiki pages are likewise polished. |
| [`pilots/`](pilots/) | Real-case manual pilot records that validated the procedures |
| [`research/`](research/) | Sourced external research inputs |
| [`runbooks/`](runbooks/) | Operational runbooks (deployment, backup/restore) |

## Highlights by Topic

- **MCP contract improvements (2026-12-17)** — design **implemented (2026-12-17)**; [ADR-0234](adr/0234-mcp-contract-improvements.md) **Accepted (2026-12-17)** —
  [`designs/2026-12-17-mcp-contract-improvements-design.md`](designs/2026-12-17-mcp-contract-improvements-design.md):
  typed `body` schemas for all 63 body-bearing tools, `structuredContent` + `isError` on REST/MCP errors, tool annotations,
  scope-aware `tools/list` and optional `CO_NEWBIZ_MCP_PROFILE`, plus `start_job`/`get_job`/`cancel_job` async jobs and six
  capability wrappers over existing REST routes (`get_financial_analysis`, `get_proxy_chain`, `get_customer_risk`,
  `get_compensation_gap`, `get_projection`, `generate_report`); MCP catalogue **126 tools**.
- **S1 default evidence acquisition (implemented 2026-12-17)** — design and [ADR-0235](adr/0235-s1-default-evidence-acquisition.md):
  [`designs/2026-12-17-s1-default-evidence-acquisition-design.md`](designs/2026-12-17-s1-default-evidence-acquisition-design.md)
  makes the OT Security v20-grade evidence workflow the default for new S1 analyses and reruns (publisher-series acquisition,
  supporting-source candidates, external-forecast comparability, sourced regional model draft, consolidated human review),
  records evidence tiers (`standard`/`limited`/`manual_curated`/`legacy_unknown`), preserves prior evidence on rerun without silent
  legacy-default downgrade, and adds generalized/domestic adapters (TC8139 + second global publisher + Korean domestic path),
  budgets, failure classification, audit, locale and offline fixture coverage (migration 0229; OT v20 and drone v17 remain immutable).

- **S8 working capital, profit tax and review automation toolkit (2026-12-17)** — designs **implemented (2026-12-17)** —
  [`designs/2026-12-17-s8-working-capital-cash-flows-design.md`](designs/2026-12-17-s8-working-capital-cash-flows-design.md)
  (working-capital schedule `bc.working_capital_outflow_krw_m.yN` up to 50 signed KRW-million values from Y1, no implicit
  terminal release; opt-in `bc.profit_tax_mode` 0/1/2 with the 2026 Korean ordinary domestic corporation national + local
  bands or paired custom rates; 40/70/75/80/85% utilization default with an 85% later-year cap and preserved blank positions;
  deterministic NPV labelled separately from stochastic p05/p50/p95) and
  [`designs/2026-12-17-s8-automation-toolkit-design.md`](designs/2026-12-17-s8-automation-toolkit-design.md)
  (read-only decision-support CLIs: `s8-compare.ts` `--sensitivity`/`--breakeven`/`--reconcile`/`--iterations`,
  `s5-staffing-check.ts`, `gate-precheck.ts`, `wacc-tax-check.ts`, `staleness-report.ts`, `execution-brief.ts`); specs implemented,
  no schema or gate change, human gate/adoption authority unchanged. Surfaces refreshed: `docs/co-newbiz.context.md`,
  `docs/planning/co-newbiz-implementation-history.md`, `docs/architecture/{ui-spec,api-spec,openapi.yaml,mcp-integration.md}`,
  business and operations manuals (en/ko), wiki S8 pages and the Flow Console blueprint (flow.spec v2.23.1 —
  `business-case-modeling` lists `comparable-case-research`).
- **Identity & standards** — [`context.md`](context.md),
  [`co-newbiz.context.md`](co-newbiz.context.md),
  [`VERSION_MANIFEST.md`](VERSION_MANIFEST.md)
- **Contracts** — [`architecture/srs.md`](architecture/srs.md),
  [`architecture/api-spec.md`](architecture/api-spec.md),
  [`architecture/openapi.yaml`](architecture/openapi.yaml),
  [`architecture/db-schema.md`](architecture/db-schema.md),
  [`architecture/ui-spec.md`](architecture/ui-spec.md),
  [`architecture/mcp-integration.md`](architecture/mcp-integration.md)
- **Governance** — [`governance/process-map.md`](governance/process-map.md),
  [`governance/raci.md`](governance/raci.md),
  [`governance/rag-framework.md`](governance/rag-framework.md),
  [`governance/governance-operations.md`](governance/governance-operations.md),
  [`governance/ops-cadence.md`](governance/ops-cadence.md),
  [`governance/traceability-matrix.md`](governance/traceability-matrix.md)
- **Security** — [`security/security-model.md`](security/security-model.md),
  [`security/security-baseline.md`](security/security-baseline.md),
  [`security/security.md`](security/security.md)
- **Design** — [`design-system/design-guide.md`](design-system/design-guide.md) plus the
  philosophy/tokens/components/screens/accessibility pages in the same folder
- **Due diligence** — the seven pages under [`dd/`](dd/), starting from
  [`dd/dd-overview.md`](dd/dd-overview.md)
- **S1 single-source pinning** — design **implemented (2026-12-15)**; ADR-0217 **Accepted (2026-12-14, design approved; implemented 2026-12-15)**; spec **implemented** —
  [`designs/2026-12-14-s1-single-source-pinning-design.md`](designs/2026-12-14-s1-single-source-pinning-design.md) (revised 2026-12-15),
  [`adr/0217-s1-single-source-pinning.md`](adr/0217-s1-single-source-pinning.md),
  [`decisions/DEC-20261214-09.md`](decisions/DEC-20261214-09.md),
  [`planning/co-newbiz-implementation-history.md`](planning/co-newbiz-implementation-history.md)
- **Overseas company financial sourcing** — design **implemented (2026-12-15)**; ADR-0218 **Accepted (2026-12-15, design approved; implemented 2026-12-15)**; spec **implemented** —
  [`designs/2026-12-15-overseas-financial-sourcing-design.md`](designs/2026-12-15-overseas-financial-sourcing-design.md) (revised 2026-12-15),
  [`adr/0218-overseas-financial-sourcing.md`](adr/0218-overseas-financial-sourcing.md),
  [`decisions/DEC-20261215-01.md`](decisions/DEC-20261215-01.md),
  [`planning/co-newbiz-implementation-history.md`](planning/co-newbiz-implementation-history.md)
- **S1 data-source gate, reference horizon, intake/rerun geography and S2–S8 S1 baseline** — designs **implemented (2026-12-15)** (S2 design **Phase 1 implemented; Phase 2–3 pending**); ADRs 0219–0222 **Accepted (2026-12-15)** —
  [`designs/2026-12-15-s1-data-source-required-gate-design.md`](designs/2026-12-15-s1-data-source-required-gate-design.md),
  [`designs/2026-12-15-s1-reference-horizon-legacy-retirement-design.md`](designs/2026-12-15-s1-reference-horizon-legacy-retirement-design.md),
  [`designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md`](designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md),
  [`designs/2026-12-15-s1-region-total-label-and-rerun-geography-design.md`](designs/2026-12-15-s1-region-total-label-and-rerun-geography-design.md),
  [`designs/2026-12-15-s2-s1-version-linkage-design.md`](designs/2026-12-15-s2-s1-version-linkage-design.md),
  [`adr/0219-s1-data-source-required-gate.md`](adr/0219-s1-data-source-required-gate.md),
  [`adr/0220-s2-s8-s1-reference-baseline.md`](adr/0220-s2-s8-s1-reference-baseline.md),
  [`adr/0221-s1-source-horizon-and-legacy-reference-retirement.md`](adr/0221-s1-source-horizon-and-legacy-reference-retirement.md),
  [`adr/0222-s1-analysis-intake-and-rerun-geography-flow.md`](adr/0222-s1-analysis-intake-and-rerun-geography-flow.md),
  [`decisions/DEC-20261215-02.md`](decisions/DEC-20261215-02.md), [`decisions/DEC-20261215-03.md`](decisions/DEC-20261215-03.md),
  [`decisions/DEC-20261215-04.md`](decisions/DEC-20261215-04.md), [`decisions/DEC-20261215-05.md`](decisions/DEC-20261215-05.md),
  [`decisions/DEC-20261215-06.md`](decisions/DEC-20261215-06.md)
- **Sizing methodology** — designs of record for
  [CAGR leg segmentation](designs/2026-12-13-cagr-leg-segmentation-design.md),
  [size-weighted forward-demand growth](designs/2026-12-13-forward-demand-growth-weighted-mean-design.md),
  [the region-share prior](designs/2026-12-14-region-share-benchmark-prior-design.md),
  [the segment axis source-first rule](designs/2026-12-14-segment-axis-source-first-design.md) and
  [S1 geographic splits](designs/2026-12-14-s1-geographic-splits-design.md);
  [anchor-source dedup](designs/2026-12-11-anchor-source-dedup-design.md) (with its
  [verified-source amendment](designs/2026-12-11-anchor-source-dedup-design.md#amendment--evidence-classes-and-the-three-source-rule-2026-12-14)
  implemented 2026-12-14); decisions in
  [ADR-0215](adr/0215-s1-region-split-grounded-or-ungrounded.md) (the region split is
  grounded on the anchor's own evidence or declared ungrounded) and
  [ADR-0216](adr/0216-cagr-never-across-a-proven-direction-change.md) (a CAGR is never taken across
  a proven direction change),
  [`DEC-20261214-07`](decisions/DEC-20261214-07.md) and
  [`DEC-20261214-08`](decisions/DEC-20261214-08.md)
- **Deal board and adjacent records** — the
  [deals period-grouping design](designs/2026-12-13-deals-period-grouping-design.md);
  [ADR-0213](adr/0213-amend-adr-0027-comp-parity-full-population-cost.md) (comp-parity harmonization
  cost over the full population) and [ADR-0214](adr/0214-value-chain-propagation-not-silent-rewrite.md)
  (value-chain propagation raises an item, a person starts the update)
- **S1 external source search and acquisition** — design **implemented (2026-12-15)**; ADR-0223 **Accepted (2026-12-15, implemented 2026-12-15)**; spec **implemented** —
  [`designs/2026-12-15-s1-search-source-acquisition-design.md`](designs/2026-12-15-s1-search-source-acquisition-design.md)
  (locale-routed multi-round search, SSRF/robots-safe page/PDF extraction with quote and numeric verification,
  citation snowballing, assisted acquisition without auto-save, `/flows` search observability),
  [`adr/0223-s1-external-source-search-and-citation-verification.md`](adr/0223-s1-external-source-search-and-citation-verification.md)
- **S1 source-domain registry is admin-managed** — ADR-0225 **Accepted (2026-12-15, implemented 2026-12-15)**; expansion of ADR-0223 D-4 —
  [`adr/0225-s1-source-domain-registry-admin.md`](adr/0225-s1-source-domain-registry-admin.md) and
  [`designs/2026-12-15-s1-search-source-acquisition-design.md` §11.5](designs/2026-12-15-s1-search-source-acquisition-design.md)
  (migration `0223_s1_source_domains.sql`: table `s1_source_domain`, 101 seeds, 8 categories incl. `financial_disclosure`;
  admin-only `GET|POST/PATCH` routes plus candidate suggestions; **no delete** — soft deactivation; runtime reads active
  rows with a JSON fallback; registry stays a hint, never a filter; admin routes never MCP-exposed. **The migration is not
  applied to the live database in this wave**)
- **S1 industry deletion policy** — design **revision and implementation 2026-12-15**; ADR-0224 **Accepted (2026-12-15)** —
  [`adr/0224-s1-industry-deletion-policy.md`](adr/0224-s1-industry-deletion-policy.md) and
  [`designs/2026-09-14-s1-industry-delete-cascade-design.md`](designs/2026-09-14-s1-industry-delete-cascade-design.md)
  (unused S1 industry deletes; unpromoted S2 work cascades with audit; promoted/confirmed usage blocks with `409 industry_in_use`)
- **Industry KSIC/pin partial update and the MCP tool** — design **implemented (2026-12-15)**; ADR-0226 **Accepted (2026-12-15, implemented 2026-12-15)** —
  [`designs/2026-12-15-mcp-industry-ksic-update-design.md`](designs/2026-12-15-mcp-industry-ksic-update-design.md) and
  [`adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md`](adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md)
  (send only the fields to change; omitted `ksic_code` preserves, `null`/empty clears; new `update_market_industry` tool; no schema change)
- **MCP tool to register a user-supplied market source** — design **implemented (2026-12-15)**; ADR-0227 **Accepted (2026-12-15, implemented 2026-12-15)** —
  [`designs/2026-12-15-mcp-record-market-external-reference-design.md`](designs/2026-12-15-mcp-record-market-external-reference-design.md) and
  [`adr/0227-mcp-record-market-external-reference.md`](adr/0227-mcp-record-market-external-reference.md)
  (new `record_market_external_reference` tool wraps the external-reference `PUT`; recorded as the calling user's reference, then `rerun_market_analysis`; retirement not exposed; no schema change)
- **Automatic English industry name** — design **implemented in working tree (2026-12-16)**; ADR-0229 **Proposed (2026-12-16, pending PM approval)** —
  [`designs/2026-12-15-industry-name-en-auto-design.md`](designs/2026-12-15-industry-name-en-auto-design.md) and
  [`adr/0229-industry-name-en-auto-suggestion.md`](adr/0229-industry-name-en-auto-suggestion.md)
  (`PATCH …/industry/{industryId}` accepts `name_en`; an LLM suggestion on create/rename only while the stored value is not human-set; S1 queries strip display tags; no schema change)
- **Region adjustment notes and the global 4-B/5-B display follow-up** — designs **implemented (2026-12-15)** —
  [`designs/2026-12-15-s1-region-adjustment-notes-display-design.md`](designs/2026-12-15-s1-region-adjustment-notes-display-design.md)
  (repeated key-adjustment clauses collapse into one shared notes row) and the
  [2026-12-14 geographic-splits design](designs/2026-12-14-s1-geographic-splits-design.md) implementation follow-up
  of 2026-12-15
  (read-time 4-B/5-B global grouping; stored payloads unchanged, pipeline parser filtering not included)
- **UI spec maintenance and pull-request automation** — [UI spec drift check](designs/2026-12-14-ui-spec-drift-check-design.md)
  **implemented (2026-12-14)** and [UI spec §13 deferral closure](designs/2026-12-15-ui-spec-13-deferral-closure-design.md)
  **implemented (2026-12-15)**; [auto-merge explicit opt-in](designs/2026-12-13-auto-merge-explicit-opt-in-design.md)
  **implemented (2026-12-14)** with [`DEC-20261213-01`](decisions/DEC-20261213-01.md)

## Top-Level Files (code dependencies — do not move)

| File | Why it stays at `docs/` top level |
|------|-----------------------------------|
| [`context.md`](context.md) | `scripts/verify-scripts.ts` `findWorkspaceRoot()` uses its existence as a root marker |
| [`phase-definitions.md`](phase-definitions.md) | `scripts/team-builder.ts` `updateWorkflowDocs()` writes to this exact path |
| [`process-flow.md`](process-flow.md) | Read/written by `scripts/co-newbiz/generate-process-flow.ts` and `app/web-next/lib/process-flow.ts` |
| [`skill-graph.md`](skill-graph.md) / [`.json`](skill-graph.json) / [`.overrides.json`](skill-graph.overrides.json) | Read/written by `scripts/generate-skill-graph.ts`, `scripts/verify-skill-graph.ts`, and the `/sync` pipeline |

## Architecture Decision Records (ADRs)

ADRs document significant decisions with Context / Decision / Consequences.
The authoritative index is [`adr/README.md`](adr/README.md).

### Lifecycle

| Status | Meaning |
|--------|---------|
| Proposed | Under consideration |
| Accepted | Current approach |
| Deprecated | No longer recommended |
| Superseded | Replaced by a newer ADR |

New ADRs follow `scripts/co-newbiz/adr-new.ts` (numbering sequence and
trigger list per design §7); see the `adr-governance` skill.
