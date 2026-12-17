---
title: MCP contract improvements — typed bodies, structured results, scope-aware listing and async jobs
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
adr: docs/adr/0234-mcp-contract-improvements.md
---

# MCP contract improvements

## Requirements

- **P0-1 Typed body schemas**: every write/generate tool that accepts a REST `body` must advertise a typed JSON Schema object (field names, types, enums, required keys) instead of an opaque generic object. Route validation remains the single authority; schemas only help clients construct valid payloads.
- **P0-2 Structured tool results**: a REST error envelope must be returned with `isError: true` and `structuredContent`; thrown MCP errors (validation, scope, unknown tool) must also carry `isError: true` and a structured error envelope. Successful results keep the text JSON fallback and add `structuredContent`.
- **P0-3 Scope-aware listing, annotations and profiles**: `tools/list` on an OAuth HTTP session filters to the token's granted scopes; every tool definition carries MCP `annotations` (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`); the repeated `locale` argument description is shortened while preserving the profile-override wording; an optional `CO_NEWBIZ_MCP_PROFILE` narrows the static catalogue (`all` default, `read`, `core`/`governance`, `s1-s4`, `s5-s7`, `s8-s12`).
- **P0-4 Async jobs and formerly deferred capabilities**: add `start_job` / `get_job` / `cancel_job` generic job meta-tools with per-server ownership isolation, progress reporting, cooperative abort propagation and TTL pruning. Expose existing REST routes for the deferred capability set (`get_financial_analysis`, `get_projection`, `get_proxy_chain`, `get_customer_risk`, `get_compensation_gap`, `generate_report`); no direct DB access and no human-only surface is added.

## Non-negotiables

- `mcp/co-newbiz/**` still calls REST only through `RestPort` (ADR-0011). No `bun:sqlite` or db module import is introduced.
- Human decision authority is unchanged: gate decisions, adoptions, approvals, countersigns and closure remain human-only; `propose_*` tools still only create proposals.
- Tool handlers keep forwarding the route body unchanged; the REST route's validation, audit, MNPI exclusion and role checks remain authoritative.
- Scope filtering never grants anything: `callTool` still performs its own per-tool scope check, and `start_job` validates the target tool's scope before starting.

## Implementation

- `mcp/co-newbiz/body-schemas.ts`: `BODY_SCHEMAS` with typed object schemas for all 63 body-bearing tools (curated overrides for high-value routes: `set_business_case_params`, `record_wacc`, `record_market_external_reference`, `record_deal_shape_evaluation`, publisher evidence, supporting sources, profile evidence, external references). `route-tool.ts` attaches the schema as `inputSchema.properties.body` while keeping the optional/required body marker.
- `mcp/co-newbiz/registry.ts`: `toToolDefinition` attaches annotations derived from tool kind (with explicit overrides such as destructive `exclude_candidate` and non-read-only `start_job`/`cancel_job`), keeps the short `locale` property, and sends `structuredContent` plus `isError` for both envelope errors and thrown errors. `ListToolsRequestSchema` resolves the request context and filters by granted scopes and the active profile. Request `signal` and progress tokens are wired into the call context.
- `mcp/co-newbiz/shared/jobs.ts`: `JobManager` (in-memory, per server instance, owner-scoped, 1-hour terminal TTL, 100 jobs per owner cap, result envelope error detection, cooperative abort). `tools/jobs.ts` exposes `start_job`, `get_job`, `cancel_job` (scope `read`, kind `read`; the inner `callTool` enforces the target tool's scope).
- `mcp/co-newbiz/profiles.ts`: profile resolver and static filter over flow-spec stages. Cross-cutting (no stage activity) and propose tools stay visible in stage profiles.
- `mcp/co-newbiz/tools/deferred-capabilities.ts`: six thin read/generate wrappers over existing REST routes: `get_financial_analysis` (`GET /api/projects/{projectId}/financial-analysis`), `get_proxy_chain` (`GET /api/projects/{projectId}/proxy-chain`), `get_customer_risk` (`GET /api/projects/{projectId}/customer-coc`), `get_compensation_gap` (`GET /api/projects/{projectId}/comp-parity`), `get_projection` (`GET /api/projects/{projectId}/business-case/bep`) and `generate_report` (`POST /api/projects/{projectId}/reports/compose`). `calibrate_chain` is covered by the existing `calibrate_proxy_chain`; `run_model` is covered by `generate_business_case`; `get_peer_benchmark` and binary `export_report` remain deferred (no REST route / binary MCP transport).
- `mcp/co-newbiz/shared/rest-port.ts` and `rest-client.ts`: `RestRequestOptions.signal` propagated through `withSignal` to HTTP `fetch` and in-process `Request`; `in-process-port.ts` route table gains the existing routes needed by the capability wrappers.
- `mcp/co-newbiz/package.json` includes the new root modules in the npm package file list.

## Verification

- `tests/unit/mcp-contract-improvements.test.ts` covers typed body schemas, annotations, locale shortening, scope/profile filtering, structured errors/structured content, async jobs (success, envelope failure, unknown/nested target, scope refusal, cancel), capability tool routes and signal propagation.
- Existing MCP suites updated for scope-aware listing and route-less job meta-tools; `mcp-coverage.ts` reports 126 tools covering 61 activities and 38 artifacts with 73 human-only exclusions; `typecheck:core`, `typecheck:web`, `audit.ts` pass.
