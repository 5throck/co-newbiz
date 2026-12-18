# Market-analysis skills upgraded for the OT-security-depth evidence workflow (design 2026-12-18)

## Problem

ADR-0235 (`2026-12-17-s1-default-evidence-acquisition-design`) made the evidence depth of the OT Security v20 analysis the default S1 workflow: standard evidence acquisition (publisher-series discovery, observation/conflict/coverage review, supporting-source candidates, external-forecast comparability, digest-bound sourced regional model, human evidence review and publish, evidence-preserving rerun). The S1 skills still described the earlier manual/optional publisher pilot and contained no guidance for the default evidence path, tiers, review state or rerun preservation. An agent following the skills could not reproduce an OT-security-depth analysis or would contradict the product's human-review and honesty boundaries.

## Approach

Upgrade the S1 market-analysis skills as how-to guides aligned with ADR-0235, keeping procedures authoritative and roles/human boundaries intact:

- **systematic-market-sizing 1.9.0** — adds the default evidence-acquisition workflow (E0–E5), `standard` vs `lightweight` modes, server-derived evidence tiers (`standard`/`limited`/`manual_curated`/`legacy_unknown`), `evidenceAcquisition` metadata/review states, evidence-preserving rerun, coverage/honesty states, an operating checklist for OT-security-depth analyses (UI panels and REST/MCP tools), the OT Security v20 acceptance exemplar with its recorded numbers (TC8139, USD 27.39B 2026 / USD 58.94B 2031 / 16.6% CAGR, 23 observations, 8 nonoverlapping locations / 66.86% coverage proxy, 2 supporting sources, 2 publisher runs, 19 source decisions, 29 distinct URLs), and anti-patterns; `sourced_regional_model` wording updated to mark it as the default model shape with manual seed as the escape hatch, a scope note reconciling the legacy eight-step multi-source method with ADR-0217 single-source pinning, and the `S1_DEFAULT_EVIDENCE_ACQUISITION` rollback switch.
- **market-data-pipeline 1.2.0** — rewrites the evidence section around E1–E3: geography-matched bounded adapters, `s1_publisher_evidence_run` snapshot, coverage/conflict honesty states, observation and calculation provenance, supporting-source candidates (analyst-confirmed only), external-forecast comparability statuses, review/tier/rerun rules, OT v20 acceptance exemplar, UI/REST/MCP surfaces, and boundaries; also documents S1 search/citation verification and user-assisted acquisition (ADR-0223/0225): locale-routed multi-round search, quote verification, publisher metadata/tier and republish dedupe, citation snowballing, search diagnostics and analyst-confirmed external-reference flow.
- **competitive-intelligence 1.2.0** — adds the S1 evidence discipline (single adopted anchor, source-native observations, no duplicate or averaged sizing, source URL/date and reported-vs-modeled labelling, honest `limited`/`legacy_unknown` labels).
- **forward-industry-research 1.2.0** — adds evidence disclaimers/citation discipline: use S1 evidence outputs, cite source locators and dates, distinguish verified vs modeled, record comparability and explicit gaps, mark unverified claims for marker rendering.
- **proxy-industry-chain 1.2.0** — adds the evidence-first rule: proxy chain only when direct market evidence is absent or fails the evidence gate after documented search; never prefer or blend a proxy over qualifying published evidence without labelling.

Registry rows in `skills/SKILLS.md`, mirror copies, `docs/VERSION_MANIFEST.md`, skill graph and lifecycle/validation gates are refreshed for the bumped versions.

## Risks and residuals

| Item | Rationale |
|---|---|
| Skills are how-to guidance, not procedure overrides | `process/flow.spec.yaml` and procedures remain authoritative; skills carry method and evidence discipline only. |
| Common `research-analysis` skill left unchanged | Owned by PM with `scope: common`; S1-specific evidence acquisition is owned by `market-data-pipeline` and `systematic-market-sizing`. |
| Existing historical versions untouched | OT v20 stays `manual_curated`; older versions read as `legacy_unknown`. |

## Tests

`bun scripts/validate-skills.ts`, `bun scripts/verify-skills.ts`, `bun scripts/skill-lifecycle-audit.ts`, `bun scripts/lifecycle-sync-audit.ts`, `bun run lint:i18n` (no UI strings changed) and the /sync audit gate.
