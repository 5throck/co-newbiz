# ADR-0234: MCP contract improvements — typed body schemas, structured results, scope-aware listing and async jobs

**Status**: Accepted (2026-12-17)
**Date**: 2026-12-17
**Deciders**: Project owner (user request to record the implemented MCP contract improvements, 2026-12-17); drafted by platform-lead
**Design of record**: `docs/designs/2026-12-17-mcp-contract-improvements-design.md`
**Related**: ADR-0011 (MCP access is REST-only), ADR-0070 (Route Handler enforcement point), ADR-0146 (admin/business separation), ADR-0154 (MCP remote transport, OAuth and proposal-only decisions), ADR-0209 (server-side idempotency precedent); extends the ADR-0154 tool surface without changing its auth model or human decision boundary

## Context

The shared MCP registry (ADR-0154) grew to 117 tools over two transports. Agent usability and safety had become the bottleneck rather than transport:

- 50 of 63 body-bearing tools advertised an opaque `body: {type: "object"}` with only a prose hint, so models had to guess field names, types and enums and often produced 400/422 payloads.
- A REST error envelope (409/422/400) was returned as a normal tool result without `isError: true`; only thrown MCP validation/scope errors marked failure. Clients could read a rejected write as success.
- Every session received the full 85KB tool list, even with a read-only OAuth token, and tools lacked MCP annotations for read-only/destructive hints.
- The shared `locale` argument description was repeated on every tool and accounted for a large share of the list payload.
- Long-running and formerly deferred capabilities had no async job contract; ten legacy engine tools were listed as waiting on a CLI-backed async surface (`get_financial_analysis`, `get_peer_benchmark`, `get_projection`, `get_proxy_chain`, `calibrate_chain`, `get_customer_risk`, `get_compensation_gap`, `run_model`, `generate_report`, `export_report`).

## Decision

1. **Typed body schemas.** Every body-bearing tool advertises a typed `inputSchema.properties.body` from `mcp/co-newbiz/body-schemas.ts` (field names, types, enums, required keys, limits). The handler still forwards the body unchanged and the REST route remains the validation, permission, audit and MNPI authority. Conservative/high-value routes are curated by hand; optional no-field generation calls remain open objects.
2. **Structured results and error signalling.** Successful tool calls return the existing JSON text plus `structuredContent`. A REST error envelope sets `isError: true` and preserves the structured error `{code, message}`; thrown MCP validation, scope and unknown-tool errors also return `isError: true` with a structured error envelope. Output schemas are not repeated per tool in `tools/list` (token-budget choice); `structuredContent` is always available.
3. **Scope-aware listing, annotations and profiles.** `tools/list` filters by the OAuth session's granted scopes (read token sees only the 52 read tools; stdio keeps the full catalogue). Every tool definition carries MCP annotations (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) derived from kind with explicit overrides. The repeated `locale` description is short while keeping the stored-profile override wording. `CO_NEWBIZ_MCP_PROFILE` optionally narrows the static catalogue (`all` default, `read`, `core`/`governance`, `s1-s4`, `s5-s7`, `s8-s12`); cross-cutting and propose tools remain visible in stage profiles. Request `signal` propagates through `RestPort` to fetch and in-process requests.
4. **Async job contract.** Add `start_job`, `get_job` and `cancel_job` meta-tools over a per-server, owner-scoped in-memory `JobManager` (`mcp/co-newbiz/shared/jobs.ts`): asynchronous execution of any registered non-job tool, status/result/error polling, best-effort progress notifications, cooperative abort, one-hour terminal TTL, 100-job per-owner cap. Job meta-tools are route-less read-kind tools; the target tool's own scope, validation and human-only refusals still run through `callTool`.
5. **Connect deferred capabilities where a REST route already exists.** Six wrappers are added in `tools/deferred-capabilities.ts`: `get_financial_analysis`, `get_proxy_chain`, `get_customer_risk`, `get_compensation_gap`, `get_projection` and `generate_report`; their existing routes are added to the in-process route table. `calibrate_chain` is covered by existing `calibrate_proxy_chain`, `run_model` by `generate_business_case`; `get_peer_benchmark` (no REST route) and binary `export_report` remain deferred. The catalogue is 126 tools: 52 read, 36 write, 29 generate, 7 propose, 2 review.
6. **Non-negotiable boundaries unchanged.** No direct DB access is introduced under `mcp/co-newbiz/**` (ADR-0011/0070); route checks, audit, MNPI exclusion and admin/business separation still run at REST (ADR-0146); gate, route, adoption, target-selection, transition, approval, closure and countersign acts remain human-only, with `propose_*` still creating proposals only (ADR-0154).

## Consequences

- Agents receive usable field/enum schemas for writes and can distinguish REST failures from success; read-only sessions see a materially smaller tool list (52 tools instead of 126) and no write/propose tools; clients get monitoring hints via annotations.
- Async callers can wrap long-running tools without holding one request open; cancellation is cooperative (already-started REST-side work is not rolled back), which must be stated in client instructions.
- The tool catalogue is now 126 entries and includes three route-less job meta-tools; `mcp-coverage.ts` explicitly exempts route-less read meta-tools from the route requirement while still enforcing scope/kind parity, activity/artifact coverage and the human-only boundary. The in-process route table grows by six existing routes.
- `get_peer_benchmark` and binary `export_report` remain open; exposing them later needs a REST route or binary transport decision, not a hidden MCP shortcut.
- Tests added in `tests/unit/mcp-contract-improvements.test.ts`; existing MCP suites updated for scope-aware listing and route-less job tools. Design registry entry `2026-12-17-mcp-contract-improvements-design` is implemented.

## Alternatives rejected

- **Generating body schemas from OpenAPI alone**: only 9 of 63 body tools had OpenAPI request schemas; route TypeScript casts and validation heuristics cover the rest without pretending missing fields exist.
- **Letting the MCP layer add local business validation**: it would duplicate the REST authority and risk drift with permission/audit rules; schemas stay descriptive.
- **Persisting jobs in SQLite / a shared worker**: the initial need is per-session polling and cancellation; an in-memory per-server manager avoids schema and deployment changes. Durable jobs can reuse the existing server-side run/job surfaces later.
- **Per-tool `outputSchema` on every definition**: repeating a generic envelope schema for 126 tools costs tool-list tokens without adding validation; `structuredContent` plus the documented envelope contract is sufficient for now.
- **Exposing binary report export with a base64 text hack**: report renders stay on the existing web/API path until an MCP resource/binary contract is decided.
