---
lang: en
status: Accepted (2026-12-15; implemented 2026-12-15)
date: 2026-12-15
---

# ADR-0226: Industry metadata partial update (`name_ko` / `ksic_code` / `pinned`) and the MCP `update_market_industry` tool

- Status: Accepted (2026-12-15; implemented 2026-12-15)
- Date: 2026-12-15
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (the admin/analyst workflow request that a KSIC code be settable on its own)
- Reviewers: platform-lead (route contract and MCP tool registration); backend-engineer (route implementation, route table); risk-officer (write permission, duplicate-code rejection)
- Design of record: `docs/designs/2026-12-15-mcp-industry-ksic-update-design.md` (implemented 2026-12-15)
- Related: ADR-0014 (migration discipline — none needed here), ADR-0146 (admin separated from business routes), ADR-0154 (MCP shared registry, scope/kind contract, in-process route table), ADR-0217 (S1 single-source pinning — the S1 list pin this field drives), ADR-0224 (S1 industry deletion policy — the same industry route family), ADR-0225 (S1 source-domain registry admin surface, same wave)
- ADR trigger: API contract change on an existing route (`PATCH /api/market-overview/industry/{industryId}` partial semantics and error codes) and a new MCP tool in the shared registry; no DB schema change, no migration.

## Context

`PATCH /api/market-overview/industry/{industryId}` existed to rename an industry. Two things made that too narrow:

1. **The KSIC code could not be corrected on its own.** The route required `name_ko` on every patch, so an analyst who had to fix a wrong or missing KSIC code (`md_industry.ksic_code`) had to re-send the name — and a caller that sent only `ksic_code` was rejected as if the request were empty. There was also no defined way to *clear* a code, which is sometimes the honest state when the code was entered by mistake.
2. **The S1 industry list pin had only a separate, partial contract.** The S1 industry table renders a star toggle that pins one industry as the "home industry" (shown at the top in the key-facts view) and the screen PATCHes `{pinned}` alone (`useMarketData.ts`'s `togglePin`). The route had a pinned-only branch for that case, but a request combining `pinned` with `name_ko`/`ksic_code` took the name/KSIC path and ignored the pin, and the name/KSIC response did not include `pinned`.

Both gaps were also visible from the MCP side: analysts drive S1 market work through MCP tools, and there was no tool for this route at all, so an agent could read an industry but not correct its metadata.

## Decision

1. **Three independently optional fields on one PATCH.** The route now accepts any non-empty subset of `name_ko`, `ksic_code` and `pinned`, and each can be sent alone or combined:
   - `name_ko` — string; trimmed; blank or non-string → `400 invalid_request` ("Industry name is required."). It is **optional** when the patch only sets the KSIC code or the pin.
   - `ksic_code` — string or `null`. **Omitted → the stored value is preserved** (a patch that only sets `pinned` never touches the code). An explicit `null` **or empty/whitespace-only string → cleared** (`NULL`). A supplied non-empty value must match the KSIC format (2–6 digits, e.g. `28121`), else `400 invalid_ksic_code` with the validator's own reason. A value that is neither a string nor `null` is rejected the same way.
   - `pinned` — boolean; anything else → `400 invalid_request` ("pinned must be a boolean.").
   - A request whose body is missing, is not an object, or carries none of the three keys → `400 invalid_request` ("Industry name is required.") — the pre-existing message is kept so existing callers and tests see an unchanged code.
2. **Duplicate KSIC codes stay refused, not silently allowed.** If the update would give two industries the same code, the route answers `409 code_in_use` (the unique constraint is caught and mapped). No auto-increment, no silent suffixing, no clearing of the other row.
3. **The response is the updated row including the pin.** `200` returns `{id, name_ko, name_en, ksic_code, naics_code, pinned}` re-read after the write, so a caller can confirm the pin state without a second GET. An unknown industry answers `404`.
4. **Write permission is `analyst`+ and admins are refused.** The route uses `requireBusinessActor(ctx, "write")` with the analyst-only message, so a viewer gets `403 role_required` and an `admin` token/session gets `403 role_forbidden` (ADR-0146: admin is not a business actor). The call is audited as before through the MCP tool-call/route audit path.
5. **One MCP tool wraps the route: `update_market_industry`.** Registered in `mcp/co-newbiz/tools/stage-tools.ts` (shared registry, `kind: "write"`, `scope: write`, `PATCH /api/market-overview/industry/{industryId}`, `body: "required"`, activity `market-research`) with the body hint `{"name_ko":"...","ksic_code":"28121"|null,"pinned":true|false} — send only the fields to change; ksic_code can be set alone`, and a description that states the partial semantics plus the route's `400 invalid_ksic_code` / `409 code_in_use` answers. `app/web-next/lib/mcp/in-process-port.ts` declares the route pattern so the tool resolves in the in-process transport, and `mcp:coverage.ts` sees the tool against the S1 `market-research` activity.
6. **No database change.** `md_industry` already carries `ksic_code` and `pinned`; the change is route semantics, tests and documentation only. No migration, no backfill, no row rewrite.

## Alternatives considered

- **Keep requiring `name_ko` and add a separate `PATCH …/ksic` route.** Rejected: it splits one row's metadata across two contracts, doubles the permission/audit surface, and the existing UI already edits these fields together.
- **Treat an omitted `ksic_code` as "clear".** Rejected: a client that only flips the pin would silently erase the code — the most destructive possible reading of an absent field.
- **Reject `""` and require `null` to clear.** Rejected: HTML forms submit empty strings, and forcing every caller to translate `""` → `null` invites the same silent-drop bug the partial contract is meant to remove.
- **Allow duplicate KSIC codes (many industries to one code).** Rejected: the code exists to keep the KSIC mapping meaningful for S1/S6 lookups and the existing unique constraint already encodes one code per industry; the risk of a silent duplicate outweighs the convenience of a permissive write.
- **Add an `admin` path for master-data correction.** Rejected: industry names and codes are business data; admin is excluded from business routes by ADR-0146, and the correction belongs to the analyst who owns the analysis.
- **Expose the route only through REST and skip the MCP tool.** Rejected: the S1 list/metadata workflow is driven through MCP by analysts and agents; an uncovered route would leave the metadata unmanageable from that surface while `mcp:coverage` reports the activity as covered by other tools.

## Consequences

- **A wrong or missing KSIC code is correctable in one call**, with an explicit way to clear it and no accidental name change, and the S1 pin is settable through a documented contract.
- **Omitted ≠ cleared.** The contract is now explicit: omitted preserves, `null`/`""` clears. Clients must send only the fields they mean to change; the MCP body hint says so.
- **Error codes are stable and specific** (`400 invalid_request`, `400 invalid_ksic_code`, `404`, `409 code_in_use`, `403 role_required` / `403 role_forbidden`), so the UI and MCP clients can branch without parsing prose.
- **MCP coverage grows by one tool** (111 tools in the shared registry at this revision) with no change to the coverage gate's activity/artifact counts.
- **No schema, no data migration.** Rollback is a code revert; stored values are untouched by the change itself.
- **Test contract.** `tests/unit/market-overview-ksic.test.ts` (44 assertions across the partial-update matrix: each field alone, combinations, omitted preservation, `null`/`""` clearing, invalid KSIC, duplicate code, non-boolean pin, missing body, unknown industry, viewer/admin refusal, response shape including `pinned`) and `tests/unit/mcp-stage-tools.test.ts` (the tool exists in the registry, forwards a partial body, requires write scope, and its declared route resolves in the in-process route table). Both pass.

## Acceptance record

- Approver: New Business Review Lead (PM) for this ADR record; the workspace owner raised the underlying request that the KSIC code be independently updatable and exposed through MCP.
- Basis: the implemented route semantics and the design `2026-12-15-mcp-industry-ksic-update-design.md`. This record does not claim that the approver reviewed this ADR text separately.
- Wording: the agent drafted this record from the implemented route, the MCP tool definition and the passing tests.
- Implementation status: **implemented (2026-12-15)** — `app/web-next/app/api/market-overview/industry/[industryId]/route.ts` (`PATCH`), `mcp/co-newbiz/tools/stage-tools.ts` (`update_market_industry`), `app/web-next/lib/mcp/in-process-port.ts` (route table), tests above. No migration; the live database schema is unchanged.
- Implementation record: design `2026-12-15-mcp-industry-ksic-update-design.md`; `docs/architecture/{api-spec.md,openapi.yaml,mcp-integration.md,srs.md}`; CHANGELOG entry 2026-12-15.
