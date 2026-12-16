---
lang: en
status: working
date: 2026-12-16
---

# S1 publisher-series implementation plan

## Outcome and current state

S1 should find comparable public tables within a publisher's report edition, show the evidence and any unresolved coverage, and save a new sizing version only after the appropriate review. The reviewed S1 version supplies the starting market evidence for S2.

Local work provides separate supporting-source registration, an optional sourced regional sizing model, a versioned source ledger and a Geographic Evidence section. The working tree contains unit tests for the model and supporting-source integration. The local development database holds OT security v20, with a USD 27.39 billion 2026 baseline, USD 58.94 billion 2031 projection, and 16.6% stated CAGR. The ledger records 23 observations. Eight nonoverlapping locations account for a 66.86% coverage proxy. Treat the historical versions and active reference as preservation checks. The co-work demo brief is an untracked companion artifact in a separate repository.

Status (2026-12-16): the bounded TC8139 pilot is implemented and reconciled onto branch `pr/20261216-s1-publisher-series` based on the fetched `origin/main` (PR #1232). Local migrations were renumbered to `0227`/`0228` after upstream `0225`/`0226`. Automated checks, the unit suite, and local development-web verification (127.0.0.1:7748, S1 `OT 보안` v20 preserved) passed; discovery added a version-scoped evidence run at base v20 without changing existing versions or the active reference. No production deployment was performed. Broader provider adapters and long-term evidence retention policy remain follow-on work. The production-like service on port 7749 remains outside the work.

## Milestones and owners

| Milestone | Owner | Deliverable and acceptance |
|---|---|---|
| 1. Stabilize local foundation | Backend engineer, frontend engineer | Verify supporting-source writes are auditable and deduplicated. Check model validation, source ownership, one world anchor, explicit residual and conservation of the global sector forecast. Confirm the report and MCP show dispositions, scope, original figures and derivations. Preserve historical versions and the active reference. |
| 2. Complete read-only discovery | Backend engineer, market-intelligence agent | Find the official TC8139 world, regional and country pages and vertical tables. Verify edition and scope before grouping. Record links, table locators, original units and periods, stated versus implied CAGR, and missing or restricted coverage. Reproduce the curated v20 coverage or explain differences. Keep the Canadian conflict unresolved and derive APAC ex-China from the cited comparable operands. Use public samples already available. |
| 3. Review typed evidence | Platform lead, frontend engineer, contract gate engineer | Agree the run, observation and calculation contracts, review permissions and retention. Preserve competing values and parent–child geography. Deduplicate aliases while keeping distinct revisions and traceable provenance. Provide review UI and REST/MCP parity through the existing permission boundary. |
| 4. Add reviewed publication | Backend engineer, market-intelligence agent, PM | Present model inputs, source dispositions, unresolved leaves, sample coverage and any fallback for human review. Use same-edition published evidence before modeled values. Check the proposed model against the approved base version and evidence snapshot. Publish only through the approved versioned write path. |
| 5. Verify and integrate | Independent reviewer, release engineer, automation engineer, PM | Run the gates below. Reconcile against the current upstream tip in an isolated branch or worktree and prepare a PM-reviewed `/sync` handoff. The owner authorizes GitHub landing and any deployment separately. |

## Validation and landing

1. Run the focused model, source, route and evidence tests, then type checks and the applicable repo, skill-mirror and design/spec gates. Add fixtures for edition mismatch, overlapping geographies, conflicting values, missing pages, limits, dedupe, revisions and transport permissions. Record commands and results for review.
2. Verify the v20 report and history on port 7748. Check the source ledger, observed and calculated values, coverage labels, and Korean and English text. Treat an SSR response as a render check. Use an authenticated browser to verify interactions and the read-only discovery flow before marking browser verification complete. Check that discovery leaves versions, the database records under review and the active reference intact.
3. Preserve the local working tree before integration. Isolate the change set against current upstream and reconcile conflicting migrations, ADR identifiers and their links, and spec registry entries. Retest the reconciled branch. Keep the local v20 data and the separate co-work brief out of the co-newbiz change set.
4. Independent review and owner acceptance were completed for the bounded pilot. The owner authorized the normal `/sync` and PR workflow; the reconciled change set was committed and PR #1232 was opened without production deployment. Merging and any later deployment remain separate owner-approved actions.

## References

- [Supporting sources, ADR-0231](../adr/0231-s1-supporting-market-sources.md)
- [Sourced regional sizing, ADR-0232](../adr/0232-s1-evidence-based-regional-sizing.md)
- [Publisher-series evidence, ADR-0233](../adr/0233-s1-publisher-series-evidence.md)
- [Publisher-series evidence design and phased acceptance](../designs/2026-12-16-s1-publisher-series-evidence-design.md)
- [Skill registry](../../skills/SKILLS.md), [market-data-pipeline](../../skills/market-data-pipeline/SKILL.md) and [systematic-market-sizing](../../skills/systematic-market-sizing/SKILL.md). Keep the platform mirrors in sync.
- [Companion demo brief and v20 evidence](../../../co-work/docs/guides/newbiz-demo-run-brief.md)
