---
title: "MCP record_market_external_reference — registering a user-supplied market data source for an industry"
status: implemented
lang: en
date: 2026-12-15
last_updated: 2026-12-15
owner: backend-engineer (MCP tool + route table), platform-lead (contract review)
domain: technical/app
related: docs/adr/0227-mcp-record-market-external-reference.md, docs/adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md, docs/adr/0154-mcp-remote-transport-oauth-and-proposal-only-decisions.md, docs/adr/0011-mcp-access-rest-only-never-direct-db.md, app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts, app/web-next/lib/market-calibration.ts, app/web-next/lib/s1-grounding.ts, mcp/co-newbiz/tools/stage-tools.ts, app/web-next/lib/mcp/in-process-port.ts, tests/unit/mcp-stage-tools.test.ts, tests/unit/mcp-record-market-external-reference.test.ts, docs/architecture/api-spec.md, docs/architecture/openapi.yaml
spec: 2026-12-15-mcp-record-market-external-reference
---

# MCP `record_market_external_reference`

- **Status**: **implemented (2026-12-15)**. ADR: `docs/adr/0227-mcp-record-market-external-reference.md`.
- **Scope**: one new MCP tool wrapping the existing `PUT /api/market-overview/industry/{industryId}/external-reference` route, its in-process route-table entry, tests and documentation. No new route, no new table, no migration, no change to S1 sizing behaviour or to the route's validation.
- **Exempt sections**: backend-only change (no screen, no component), so the Accessibility and Preview sections of the design template do not apply.

## 1. Problem

An analyst who drives S1 market work through an AI client can already read analyses (`get_market_analysis`), start one (`generate_market_sizing_draft`), and re-run one (`rerun_market_analysis`). The re-run is only a meaningful repeat when the analyst can first hand the analysis a better basis: a market data source the analyst has found (a published report, an agency statistic) with its figures. Today that registration is possible only through the web form, which calls `PUT /api/market-overview/industry/{industryId}/external-reference`. An agent working for the analyst therefore stops at "please open the web form", and the "register source, then re-run" loop cannot be completed in one session.

The stored row is what makes the loop work: `market_external_reference` rows with `captured_from = "user"` are treated as grounded by selection (`externalGroundingOfCandidate` in `app/web-next/lib/s1-grounding.ts` accepts `origin === "recorded_reference" && capturedFrom === "user"`), and a recorded reference takes precedence over the LLM prior on the next analysis.

## 2. Change

One tool, `record_market_external_reference`, in the shared registry (`mcp/co-newbiz/tools/stage-tools.ts`, one tool set on stdio and on the remote `/api/mcp` transport). It follows the ADR-0226 `update_market_industry` pattern exactly:

| Aspect | Value |
|---|---|
| Registry entry | `kind: "write"`, `scope: write`, `PUT /api/market-overview/industry/{industryId}/external-reference`, `body: "required"`, activities `market-research` + `data-source-acquisition` |
| Body | Passed through unchanged to the route; the route (`validateExternalReferenceInput` in `app/web-next/lib/market-calibration.ts`) is the only validator. The tool carries no business logic |
| Body hint | Lists the route's real fields: `source_label` (required), `source_url`, `market_geography` (`domestic`/`global`, required), `target_year` (> 2026, required), `external_cagr_pct`, `external_size_b`, `base_year`, `base_size_b`; at least one of CAGR (> 0) / `external_size_b` / `base_size_b` is required |
| Description | States that the record is a **human-recorded reference attributed to the calling user** (not an agent finding), that it supersedes the current active reference while keeping earlier rows, that the write is audited, the route's error codes, and that the **next step is `rerun_market_analysis`** |
| Route table | `app/web-next/lib/mcp/in-process-port.ts` declares `/api/market-overview/industry/:industryId/external-reference` so the tool resolves on the in-process transport (the registry-wide "every tool route resolves" test enforces it) |

### 2.1 What the route does with the call (unchanged)

- Permission: `requireBusinessActor(auth, "write")` — analyst+; a viewer answers `403 role_required`; an `admin` answers `403 role_forbidden` (ADR-0146). Through MCP the principal is the OAuth-delegated human, never a service identity.
- Validation: `400 source_required` / `market_geography_required` / `invalid_market_geography` / `year_required` / `invalid_cagr` / `invalid_size` / `invalid_base_size` / `invalid_base_year` / `size_or_cagr_required`; `422 reference_incoherent` (implied vs stated CAGR differ by more than 1.5pp/yr); `404` unknown industry.
- Write: `appendExternalReference` inserts a new version with `captured_from = "user"` and `created_by = <calling user>`, supersedes the previously active rows (kept, never deleted), and appends the audit row `market_external_reference.set` under the calling user.
- Response: `201 {reference}` (the derived view including `primaryEligible`, `reason`, `market_geography`).

### 2.2 Retirement — deliberately left out

The same route file has a `DELETE` handler that supersedes (retires) a reference by id. It is **not** exposed. Retiring a reference changes which basis the next analysis uses and is the path the web UI places behind an explicit person click (the "retire legacy reference and re-analyse" action); the registration tool is additive and reversible by a later record, retirement is not exposed as a tool and is refused by the in-process port (`HUMAN_ONLY_ROUTES`, section 4a).

## 3. Security model

- **Agents inherit the calling user's permissions and have no account of their own.** The tool runs the real route as the OAuth-delegated human. A read-only token cannot call it (`MCPScopeError` before any route call); a viewer principal is refused by the route (`403 role_required`); an admin principal is refused (`403 role_forbidden`). No service account, no elevated role, no route-level shortcut (ADR-0011, ADR-0154).
- **Provenance is the calling user's.** The stored `captured_from` is `"user"` and `created_by` is the caller, because the analyst whose token the agent uses is accountable for the figures they chose to record. The tool description says so, so an agent does not present the value as its own research. No new `captured_from` value is introduced; the route's own provenance model is unchanged.
- **Audited.** The route writes `market_external_reference.set` under the calling user; the MCP transport additionally records the tool call (ADR-0154 audit rule: argument hash, never arguments).
- **Not a decision.** The reference is an input to the next analysis; it does not approve a gate, change a grade, or record an investment decision. Gate approval and decisions remain human-only (project non-negotiable boundary 2).
- **No MNPI/project data.** The route is industry-scoped master/analysis data; no project membership filter applies and none is bypassed.

## 4. Tests

| Test | Pins |
|---|---|
| `tests/unit/mcp-stage-tools.test.ts` — `record_market_external_reference forwards the PUT body, requires write scope, and states attribution` | Registry entry (route, scope `write`, kind `write`); the route resolves in the in-process table; description mentions the calling user and `rerun_market_analysis`; the body hint names every accepted field; a `read`-only token is refused with `MCPScopeError` and no call is made; a write token forwards `PUT …/ind%201/external-reference` with the body unchanged |
| `tests/unit/mcp-stage-tools.test.ts` — registry-wide route-resolution test | The new tool's route resolves and its module exports `PUT` |
| `tests/unit/mcp-record-market-external-reference.test.ts` | End to end through `InProcessRestPort` on a real database: viewer refused and nothing written; unknown industry → not found; route validation errors surface unchanged; analyst call stores `captured_from "user"` / `created_by` = caller and the `market_external_reference.set` audit row under the caller; a second record supersedes the active one and keeps the earlier row |
| `bun scripts/co-newbiz/mcp-coverage.ts` | 112 tools cover 61 activities and 38 artifacts; 73 human-only exclusions still enforced |
| Existing | `tests/unit/mcp-oauth.test.ts`, `tests/unit/market-calibration.test.ts`, `tests/unit/external-reference-supersede.test.ts` stay green |

## 4a. Security review hardening

Four changes from the same-day security review (details and rationale in ADR-0227 "Security review hardening"):

1. `validateExternalReferenceInput` requires a present `source_url` to match `^https?://` (case-insensitive), else `400 invalid_source_url`; blank/`null`/absent stay "no URL".
2. Caps: `source_label` <= 300 (`400 source_label_too_long`), `source_url` <= 2048 (`400 source_url_too_long`). The stored label/URL reach an LLM prompt only indirectly, through `anchor.sources` rendered by `anchorPromptBlock` in the S2 entry-market draft route; no prompt was changed.
3. The `market_external_reference.set` audit target is `<industryId>@<via>` with `via = callPathOf(auth)` (`ui`/`api`/`mcp`), the ADR-0165 addendum convention (`audit_log` has no detail column).
4. `DELETE …/external-reference` is in `HUMAN_ONLY_ROUTES` (port answers `human_only`) and in `mcp-coverage.exclusions.yaml` (`external-reference-retire`); the coverage gate now reports 73 human-only exclusions. The route handler itself is unchanged.

Tests: the same new test file covers each point (section 4 table).

## 5. Non-goals

- No change to the route's contract beyond section 4a, the coherence check, or the `market_external_reference` schema; no migration.
- No MCP exposure of the supersede/retire `DELETE` handler (see 2.2, 4a) and no MCP read tool for the reference (`GET` stays reachable through the analysis reads the analyst already has; adding it is a separate change).
- No agent-attributed provenance class (`captured_from = "agent"`); attribution stays with the calling user.
- No automatic re-run after recording: `rerun_market_analysis` stays a separate, explicit call.

## 6. Documentation of record

`docs/architecture/api-spec.md` (external-reference PUT row), `docs/architecture/openapi.yaml` (PUT description), `docs/architecture/mcp-integration.md` (registry counts and tool list), `docs/architecture/srs.md` §18 (FR-IND-03), `docs/manuals/mcp-user-guide.md` and `docs/manuals/mcp-user-guide_ko.md`, `docs/README.md` / `docs/README_ko.md` (index entry), ADR-0227.
