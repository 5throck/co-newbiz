---
title: Publisher-series acquisition and evidence review for S1
status: implemented
date: 2026-12-16
---

# Publisher-series acquisition and evidence review for S1

## Objective and current gap

Recover public evidence reachable from the publisher's market report but omitted by the initial search. Give the S1 reviewer the original figures, defined scope and coverage record before they become sizing inputs.

S1 Search Assist accepts keywords or one URL and returns candidate pages, verified quotes and external-reference prefill. It does not inventory the tables in a report edition. Search diagnostics record candidates, fetch outcomes and quoted lineage. The analysis detail API exposes recent blocking diagnostics separately from the saved matrix. The source-domain registry classifies domains and priorities. It does not identify report series, related tables or geographic descendants.

The OT security v20 example shows that the web report can keep TC8139 observations and conflicting values beside the model. Finding and entering those figures still takes a manual review of the publisher's related pages.

## Design decisions

### 1. Discover same-edition publisher material

Use the existing search and domain policy to find an eligible original report. Let an analyst also supply a public report URL. Resolve publisher, edition or report code, market definition and forecast horizon. Record the source URL, fetch date and content digest. A matching domain or similar title alone is insufficient to classify a page as part of the same edition.

Build a bounded discovery queue from the publisher's report links and contents, geographic drill-downs, vertical pages and public downloads. For uncovered requested scopes, make a bounded same-publisher search using the exact edition and geography or table dimension. Prioritize the world report, regional totals, relevant country pages and vertical cross tables. Retain the URL plus the reason each linked page was accepted, excluded or left ambiguous. Treat canonical aliases and HTML/PDF copies as views of the same observation. Keep changed revisions with the same URL distinguishable by digest and retrieval time.

Reuse the existing URL policy, redirects and content limits. Add limits on page counts, depth, retries, elapsed time and per-publisher requests. Support continuation from an incomplete run and deduplicate fetches. Record restricted access and exhausted budgets as separate states. Do not bypass access controls or revive a retired reference through a new link alias.

### 2. Preserve the report's original observations

Extract semantically labeled rows from visible HTML and PDF tables. Let interpretation propose a candidate only when checked against the cited row, column and title. Keep unreadable cells unknown.

Each observation has an edition and source identifier, URL, retrieval timestamp, table and cell locators, original label and value, currency, unit multiplier, market definition, measure, geography, sector taxonomy, years, and reported actual/estimated/forecast status. Preserve any published share denominator, stated CAGR and period. Keep normalized numeric values alongside the original values. Record short excerpts or hashes under the source retention rules. Preserve third-party lineage when a page quotes another publisher. Treat ambiguous values and disagreement inside one publication as review items; retain competing values rather than picking one during extraction.

Maintain an explicit calculation record for geographic subtraction, conversions, implied growth, or sample-weighted proportions. Store operands by observation ID, arithmetic, units, output scope, precision and decision rationale. Report stated CAGR and endpoint-implied CAGR separately.

### 3. Show coverage and validate geographic comparability

At discovery start, declare requested geographies, focus sectors, measures and horizons. Track coverage by edition and scope. Distinguish verified evidence, conflict, a table listed without public values, restricted access, unavailable page, evidence absent from reviewed materials, inapplicable scope, and search incomplete. An exhausted budget yields an incomplete state. Claim absence only after checking relevant official contents, known publisher pages and an explicit search. A partial run remains useful as evidence with visible limits.

Map publisher geography to app codes using explicit containment, disjoint, partial overlap or unknown relations. Prohibit double counting parent regions with their children or overlapping samples. Require common edition, time, measures, definitions and compatible geography for expressions such as APAC minus China. Check positive residual and aggregate reconciliation. Keep missing countries unknown. Label any residual with its actual unallocated scope.

### 4. Keep evidence and model use independently reviewable

Prefer complete, verifiable observations within the adopted edition. Keep other editions or publishers as comparisons unless their scopes and units are reconciled. Distinguish a conflict between claims of the same measure from legitimate differences in periods or market coverage. Carry each decision and reason in a version-linked record.

When a global sector breakdown is unavailable, show the gap or a separately labeled proxy. A proposal cites its disjoint sample, coverage denominator, missing geography, residual treatment and normalization target. Show the source-native and modeled values side by side only for explicitly comparable scopes. Block unsupported fallback publication until the analyst reviews the source assumptions and a human accepts the fallback. Use the existing data-source-required behavior when the anchor is unsupported. Discovery and review proposals do not alter the active reference, trigger a rerun, change RAG confidence or publish a new sizing version.

## Web, API and MCP

- **S1 browser**. Add a publisher-series evidence review action beside Search Assist. Show the edition and geographic coverage matrix, page and table navigation, original values, comparisons and conflicts, and any later model proposal. Show search limits and review decisions. Use the existing S1 Market Size summary and the source-grouped External data tab (last report tab) for the saved snapshot.
- **Shared service**. Define strict, versioned schemas for evidence run, source observation, calculation and disposition. Persist durable run-scoped evidence, and link the successful version to the exact run and immutable snapshot digest. Preserve failed-run diagnostics with their run IDs. Older reports continue to render if evidence is absent. Specify machine errors for a partial run, ambiguous scope and publication review required.
- **MCP**. Expose the same run initiation/draft and read/list operations through the shared REST port after approval. Respect existing role and scope checks, budgets and audits. A write-capable analyst may request research. Human acceptance remains a distinct action linked to the reviewed snapshot and base version. Existing seed, supporting source and reference operations retain their semantics.
- **Governance**. Source-domain administration remains an admin action. Record evidence provenance, manual dispositions, model limitations and a review event. Confirm durable storage format, retention, and the precise approval authority during design review. If persistence requires new database tables, approve the schema and migration plan before implementation.

## Rollout and tests

| Phase | Scope | Acceptance |
|---|---|---|
| 1 | Feature-flagged TC8139 adapter with read-only discovery, extraction and coverage. | Find the world and relevant country pages of the official edition. Match the curated v20 source coverage or explain each unresolved scope. |
| 2 | Evidence review UI and API/MCP parity for typed observations. | Show both Canada overview and vertical table totals as a conflict. Flag conflicting world-template values. Keep Thailand and other country figures attached to their original period. Reproduce APAC excluding China from the two cited operands. |
| 3 | Draft model and explicit review before publish. | Preserve adopted world totals and endpoint. Flag sector sample proxy and reconcile its coverage. Reject overlapping region and country aggregation. An unsupported fallback requires recorded human approval. |
| 4 | Additional publisher adapters and broader rollout after regression. | Repeat requests stay within budgets and remain idempotent. Restricted pages, timeout and quota exhaustion return partial coverage. Existing S1 versions, active references, source retirement and S1-to-S2 carryover keep their behavior. |

Test report-edition mismatch, aliases and revisions, geographic overlap, currencies and reporting years, original versus implied growth, inaccessible previews, conflicting scope, orphan quotes, malformed extraction, and retries. Include REST and MCP permissions, origin/run audit, Korean and English reporting, and a no-write comparison against historical v20. Use offline fixtures for repeatable extraction checks.

## Implemented TC8139 workflow

The S1 report's Publisher Evidence panel can scan the TC8139 world URL or one of its official geographic pages. The adapter seeds the pilot with the public world and geographic pages used to construct v20 and follows eligible publisher links under the same report path. It preserves public overview excerpts and table rows with a source link, extracted-content digest and locator. It reports page and time budget exhaustion, fetch failures and unmatched editions. A possible conflict involving a table with unconfirmed units is marked separately from a same-unit comparison. The pilot does not treat a page with narrative evidence as proof that all its detailed industry tables are available.

Authenticated browser and MCP calls can record and retrieve immutable evidence runs. An identical run at the same base version reuses the stored snapshot. Drafts hold the strict S1 sourced regional model, a validated regional preview and a model digest. The reviewer can approve or reject the exact digest from a human browser session, with rationale. Approval requires acknowledging scope overlap, conflicts, gaps and model assumptions. An approved model is eligible for a separate publish action; changing its input or the current base version requires a new review. The linked snapshot and decision can be reopened from the published analysis.

The TC8139 adapter is a bounded pilot. Broader provider discovery, automated cross-publisher scope reconciliation, and automatic extraction of all table formats are follow-on work. Country-set comparison rejects duplicate countries in declared region membership and cannot infer unlisted or ambiguous memberships. The reviewer remains responsible for the proxy and its source mapping.

## Open questions for design review

The pilot uses analyst browser approval and analyst publication. Review the long-term snapshot retention policy, further publisher coverage and provider budgets before enabling additional adapters.
