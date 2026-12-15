---
title: "S1 industry metadata partial update (name/KSIC/pin) and the MCP update_market_industry tool"
status: implemented
lang: en
date: 2026-12-15
last_updated: 2026-12-15
owner: backend-engineer (route + MCP tool), platform-lead (contract review)
domain: technical/app
related: docs/adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md, docs/adr/0154-mcp-remote-transport-oauth-and-proposal-only-decisions.md, docs/adr/0146-admin-role-business-content-separation.md, app/web-next/app/api/market-overview/industry/[industryId]/route.ts, app/web-next/lib/ksic.ts, mcp/co-newbiz/tools/stage-tools.ts, app/web-next/lib/mcp/in-process-port.ts, tests/unit/market-overview-ksic.test.ts, tests/unit/mcp-stage-tools.test.ts, docs/architecture/api-spec.md, docs/architecture/openapi.yaml
spec: 2026-12-15-mcp-industry-ksic-update-design
---

# S1 industry metadata partial update and the MCP `update_market_industry` tool

- **Status**: **implemented (2026-12-15)**. ADR: `docs/adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md`.
- **Scope**: the existing `PATCH /api/market-overview/industry/{industryId}` contract, one new MCP tool, and their tests/documentation. No new route, no new table, no migration, no change to S1 sizing behaviour.

## 1. Problem

`PATCH /api/market-overview/industry/{industryId}` split its contract into two branches: a pinned-only branch (`name_ko` absent and `pinned` boolean) and a name/KSIC branch that required `name_ko`. Consequences observed in the working tree:

1. A wrong or missing KSIC code could only be corrected by re-sending the name, and a body with only `ksic_code` was rejected as empty.
2. The pinned-only branch handled the star toggle's `{pinned}` request, but combining `pinned` with `name_ko`/`ksic_code` ignored the pin, and the name/KSIC response did not include `pinned`.
3. `ksic_code` clearing (`null`/empty string) had no tested or documented contract.
4. No MCP tool existed for the route, so the S1 metadata workflow — driven through MCP by analysts and agents — could read an industry but not correct it.

## 2. API contract (implemented)

`PATCH /api/market-overview/industry/{industryId}` — `Content-Type: application/json`.

| Field | Type | Semantics |
|---|---|---|
| `name_ko` | string | Optional. Trimmed. Blank or non-string → `400 invalid_request` ("Industry name is required."). |
| `ksic_code` | string \| null | Optional. **Omitted → stored value preserved.** `null` or empty/whitespace-only string → **cleared** (`NULL`). Non-empty → must match 2–6 digits (e.g. `28121`), else `400 invalid_ksic_code` with the validator's reason (`lib/ksic.ts` `parseKsicInput`). Non-string/non-null → `400 invalid_ksic_code`. |
| `pinned` | boolean | Optional. Non-boolean → `400 invalid_request` ("pinned must be a boolean."). |

Rules:

- Any non-empty subset is accepted; each field can be sent alone (`{ksic_code:"28121"}`, `{pinned:true}`, `{name_ko:"…"}`) or combined.
- A missing body, a non-object body, or a body carrying none of the three keys → `400 invalid_request` ("Industry name is required."). The pre-existing message is deliberately kept so existing callers and tests see an unchanged code.
- Unknown industry → `404`.
- Duplicate `ksic_code` → `409 code_in_use` (the unique constraint is caught and mapped; nothing is auto-suffixed or cleared).
- `200` returns the updated row re-read after the write: `{id, name_ko, name_en, ksic_code, naics_code, pinned}`.
- Permission: `requireBusinessActor(ctx, "write")` — analyst+ writes, viewer → `403 role_required` (analyst message), `admin` → `403 role_forbidden` (ADR-0146).

## 3. MCP tool

`update_market_industry` in `mcp/co-newbiz/tools/stage-tools.ts` (shared registry, one tool set on both transports):

- `kind: "write"`, `scope: write`, method `PATCH`, path `/api/market-overview/industry/{industryId}`, `body: "required"`, activity `market-research`.
- `bodyHint`: `{"name_ko":"...","ksic_code":"28121"|null,"pinned":true|false} — send only the fields to change; ksic_code can be set alone`.
- Description states the partial semantics and the route's `400 invalid_ksic_code` / `409 code_in_use` answers, and that the call is audited as an MCP tool call.
- `app/web-next/lib/mcp/in-process-port.ts` declares the route pattern `/api/market-overview/industry/:industryId` with the route module loader, so the tool resolves in the in-process transport. `scripts/co-newbiz/mcp-coverage.ts` sees the tool against the S1 `market-research` activity (tool count 111; activity/artifact coverage unchanged).

## 4. Non-goals

- No bulk KSIC import/backfill and no automatic KSIC suggestion.
- No `admin` master-data path for industry metadata (admin is excluded from business routes, ADR-0146).
- No change to `md_industry`'s schema (both columns already existed), no migration, no row rewrite.
- No new S1 sizing behaviour: the pin is a list-presentation field, not a source-eligibility input.

## 5. Verification

| Check | Result |
|---|---|
| `tests/unit/market-overview-ksic.test.ts` | 44 assertions pass — per-field and combined patches, omitted `ksic_code` preservation, `null`/`""` clearing, invalid KSIC, duplicate code (`409 code_in_use`), non-boolean pin, missing/empty body, unknown industry (404), viewer and admin refusal, response shape including `pinned` |
| `tests/unit/mcp-stage-tools.test.ts` | Registry contains `update_market_industry`; forwards a partial PATCH body; read-scope token is refused; declared route resolves in the in-process route table |
| `bun scripts/co-newbiz/mcp-coverage.ts` | 0 errors — 111 tools cover 61 activities and 38 artifacts; no human-only exclusion gained a tool |

## 6. Documentation of record

`docs/architecture/api-spec.md` (§11.4 row for `GET/PATCH /api/market-overview/industry/:industryId`), `docs/architecture/openapi.yaml` (`patch` summary/description on `/api/market-overview/industry/{industryId}`), `docs/architecture/mcp-integration.md` (tool catalog / registry overview), `docs/architecture/srs.md` §18 (FR-IND-01, FR-IND-02), ADR-0226.
