---
lang: en
status: Accepted (2026-12-15; implemented 2026-12-15)
date: 2026-12-15
---

# ADR-0227: MCP `record_market_external_reference` — registering a user-supplied market data source for an industry

- Status: Accepted (2026-12-15; implemented 2026-12-15)
- Date: 2026-12-15
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (the request that an analyst's agent be able to register a user-supplied market source and then re-run the analysis)
- Reviewers: platform-lead (MCP tool registration and contract); backend-engineer (tool, route table); security-engineer (attribution and audit conformance); risk-officer (provenance of a human-recorded reference)
- Design of record: `docs/designs/2026-12-15-mcp-record-market-external-reference-design.md` (implemented 2026-12-15)
- Related: ADR-0011 (MCP is REST-only, never direct DB), ADR-0146 (admin separated from business routes), ADR-0154 (MCP shared registry, scope/kind contract, in-process route table, audit rule), ADR-0226 (the `update_market_industry` precedent this ADR follows), ADR-0221 (S1 legacy reference retirement — the retirement path left out here), design `2026-09-18-s1-growth-gap-calibration` (the reference model and its fallback ladder)
- ADR trigger: a new MCP tool in the shared registry (MCP tool scope). No API contract change, no DB schema change, no migration.

## Context

`PUT /api/market-overview/industry/{industryId}/external-reference` stores a human-recorded external reference (source label, optional URL, market geography, target year, CAGR and/or size figures) in `market_external_reference` with `captured_from = "user"`. Selection treats such a row as grounded (`externalGroundingOfCandidate` accepts `origin === "recorded_reference" && capturedFrom === "user"`), and a recorded reference outranks the LLM prior on the next analysis — the first link that breaks "re-run = simple repeat".

The only caller was the web form. Analysts who drive S1 through an AI client could re-run an analysis (`rerun_market_analysis`) but could not first give it the source they had found, so the loop "register the source, then re-run" could not finish in one MCP session and the agent had to hand back to the web UI.

## Decision

1. **One MCP tool wraps the existing route: `record_market_external_reference`.** Registered in `mcp/co-newbiz/tools/stage-tools.ts` (shared registry, `kind: "write"`, `scope: write`, `PUT /api/market-overview/industry/{industryId}/external-reference`, `body: "required"`, activities `market-research` and `data-source-acquisition`). The body is forwarded unchanged; the route's `validateExternalReferenceInput` remains the only validator and the tool carries no business logic (ADR-0011, ADR-0154).
2. **The body hint lists the route's accepted fields**: `source_label` (required), `source_url`, `market_geography` (`domestic`/`global`, required), `target_year` (> 2026, required), `external_cagr_pct`, `external_size_b`, `base_year`, `base_size_b`, and the rule that at least one of CAGR (> 0) / `external_size_b` / `base_size_b` is required.
3. **The description states the provenance honestly.** The output is a human-recorded reference attributed to the calling user (`captured_from "user"`, `created_by` = the caller), not an agent finding; it supersedes the industry's current active reference while earlier rows are kept; the write is audited; the route's validation answers are listed (including `422 reference_incoherent`); and the **next step is `rerun_market_analysis`**. The tool does not trigger the re-run itself.
4. **Permissions are the caller's, not the agent's.** The in-process port runs the real route as the OAuth-delegated human: a `read`-only token is refused before any route call, a viewer principal answers `403 role_required`, an `admin` principal answers `403 role_forbidden` (ADR-0146). No service account, no elevated role, no direct DB path.
5. **Audit is the route's.** `appendExternalReference` writes `market_external_reference.set` under the calling user, with the call path in the target (see "Security review hardening"); the MCP transport additionally records the tool call (argument hash only, ADR-0154). No new audit action is introduced and `audit_log` gains no delete path.
6. **`app/web-next/lib/mcp/in-process-port.ts` declares the route** `/api/market-overview/industry/:industryId/external-reference` so the tool resolves on the in-process (remote) transport; the registry-wide route-resolution test and `mcp:coverage` enforce this.
7. **Retirement is left out and human-only.** The route's `DELETE` handler (supersede by id) is not exposed as a tool and is refused by the in-process port (see "Security review hardening"). It changes the basis of the next analysis and the web UI puts it behind an explicit person click.
8. **No schema change.** `market_external_reference` already carries every field; no migration, no backfill.

## Alternatives considered

- **Add a new provenance class `captured_from = "agent"` for MCP-recorded references.** Rejected: selection and the route's coherence/eligibility logic key on `"user"`; a new class would need changes in `s1-grounding.ts`, the reference view and the UI, and would blur the accountability rule — the analyst whose token the agent uses chooses and answers for the figures. Honesty is carried by the tool description and the audit trail instead.
- **Expose both registration and retirement in one tool, or add a separate retire tool now.** Rejected for this change: retirement is destructive of the active basis, has an explicit-click UI convention, and nothing needs it yet. Registration is additive and a later record supersedes a wrong one.
- **Have the tool call `rerun_market_analysis` after recording.** Rejected: two effects (a record and a long-running re-run) in one call hide the second from the caller; the explicit next step keeps each write reviewable and audited on its own.
- **Skip the tool and tell the analyst to use the web form.** Rejected: it breaks the one-session loop that the S1 MCP workflow is meant to support, and `mcp:coverage` would keep reporting the data-source activity as covered by other tools only.
- **Validate in the tool (zod) before calling the route.** Rejected: it would duplicate `validateExternalReferenceInput`, and the two would drift; the route is authoritative and its error envelope reaches the caller unchanged.

## Consequences

- **An analyst's agent can register a user-supplied source and re-run in one session**, under the analyst's own permissions and with an audit row naming the analyst.
- **Attribution rests on the analyst.** The stored row says `user`; an agent that records a figure on the analyst's instruction creates a reference the analyst is accountable for. The description tells the agent to say so rather than present the value as its own research.
- **MCP coverage grows by one tool** (112 tools in the shared registry at this revision: 42 `read`, 63 `write`, 7 `propose`) with no change to the coverage gate's activity/artifact counts (61 activities, 38 artifacts, 73 human-only exclusions).
- **No contract drift.** The route, its error codes and `docs/architecture/openapi.yaml` operations are unchanged; only descriptions that mention the MCP tool are added.
- **Rollback** is a code revert; stored references are ordinary route output and stay valid.
- **Test contract.** `tests/unit/mcp-stage-tools.test.ts` (registry entry, scope, route resolution, description/body-hint content, read-token refusal, forwarded PUT) and `tests/unit/mcp-record-market-external-reference.test.ts` (end to end through the in-process port on a real database: viewer refusal, unknown industry, validation passthrough, `captured_from "user"` / `created_by` = caller, audit row under the caller, supersession keeps the earlier row). Both pass, as do `mcp-oauth.test.ts`, `market-calibration.test.ts`, `external-reference-supersede.test.ts` and `bun scripts/co-newbiz/mcp-coverage.ts`.

## Security review hardening

A security review of the change (same day) led to four additions. They are part of this decision and are implemented with it; none changes the DB schema.

1. **`source_url` accepts only `http://` or `https://`** (case-insensitive, `^https?://`). A present, non-blank value that does not match, or is not a string, answers `400 invalid_source_url`; absent, `null` and blank still mean "no URL". The value is stored and later rendered as a link, so `javascript:`/`data:` URLs must never be recordable. Enforced in `validateExternalReferenceInput`, so the web form and the MCP tool share it.
2. **Length caps**: `source_label` at most 300 characters (`400 source_label_too_long`), `source_url` at most 2048 (`400 source_url_too_long`).
   - Prompt reach (investigation only, no prompt refactor): the stored label and URL do reach an LLM prompt, indirectly. A recorded reference that matches the analysis is copied into the version's `anchor.sources` (`label`, `sourceUrl`); the S2 entry-market draft route renders those rows as plain text in its prompt through `anchorPromptBlock` (`lib/anchor-source-evidence.ts`). They are not interpolated into the S1 sizing pipeline's own prompts: there the label feeds selection logic, stored tolerance/provenance notes and the calibration sweep view, and the URL feeds only search-domain hints and identity matching. The caps and the http(s) rule bound that surface; stripping control characters or line breaks from the label is not done here and stays a residual item for the prompt owner.
3. **The audit row records the call path.** `market_external_reference.set` now has target `<industryId>@<via>` where `via = callPathOf(auth)` (`ui` cookie session, `api` bearer, `mcp` in-process principal), following the ADR-0165 addendum convention because `audit_log` has no detail column. `appendExternalReference` takes an optional `via` (omitted → `unknown`, for the pipeline's own call and older callers).
4. **Retirement is human-only by policy.** `DELETE /api/market-overview/industry/:industryId/external-reference` is added to `HUMAN_ONLY_ROUTES` in `app/web-next/lib/mcp/in-process-port.ts` (the port answers `human_only`) and to `scripts/co-newbiz/mcp-coverage.exclusions.yaml` as `external-reference-retire` (73 human-only exclusions), so a future tool cannot wrap it unnoticed and the coverage gate checks both sides. This is enforced at the in-process port only: the route itself still accepts a bearer or cookie `analyst`+ caller, as before.

Tests: `tests/unit/mcp-record-market-external-reference.test.ts` (javascript:/data:/ftp/scheme-less/non-string URL refused, http(s) case-insensitive accepted, over-length label and URL refused with the limits themselves accepted, audit target carries `@mcp` and `@ui`, DELETE refused by the port with the active reference unchanged, no registry tool wraps the route).

## Acceptance record

- Approver: New Business Review Lead (PM) for this ADR record; the workspace owner raised the underlying request.
- Basis: the implemented tool definition, the existing route semantics and the design `2026-12-15-mcp-record-market-external-reference-design.md`. This record does not claim that the approver reviewed this ADR text separately.
- Wording: the agent drafted this record from the implemented tool, the route and the passing tests.
- Implementation status: **implemented (2026-12-15)** — `mcp/co-newbiz/tools/stage-tools.ts` (`record_market_external_reference`), `app/web-next/lib/mcp/in-process-port.ts` (route table), tests above. The route and the database schema are unchanged.
- Implementation record: design `2026-12-15-mcp-record-market-external-reference-design.md`; `docs/architecture/{api-spec.md,openapi.yaml,mcp-integration.md,srs.md}`; `docs/manuals/mcp-user-guide{,_ko}.md`.
