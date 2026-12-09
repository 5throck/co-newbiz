---
lang: en
date: 2026-12-09
status: approved
owner: platform-lead (design), backend-engineer (repository and route), frontend-engineer (locale keys and client test), data-architect (Prisma alignment review), pm (dispatch)
related: docs/adr/0209-server-side-duplicate-protection.md, docs/adr/0210-value-chain-link-supersede.md, docs/designs/2026-12-09-server-side-idempotency-design.md, docs/designs/2026-12-09-duplicate-link-feedback-design.md, docs/designs/2026-12-09-value-chain-topology-edge-direction-design.md, ADR-0002, ADR-0012, ADR-0069
spec: 2026-12-09-link-write-path-protection-design
---

# Design: Link Write-Path Protection (ADR-0209 follow-ups, bundle C)

> **Scope**: approved by the user on 2026-12-09 as bundle C of the ADR-0209 follow-ups. No migration, no schema change, no new route. Evidence read at `1b9344d7`.

> **Approval**: Scope approved by the user on 2026-12-09 as bundle C of the ADR-0209 follow-ups, with no open user choices. Implementation is in progress; status stays `approved` until merge.

## Problem and evidence

| # | Anchor | Finding |
|---|---|---|
| E1 | `db/repositories/value-chain-link.repository.ts` `registerValueChainLink` | One IMMEDIATE transaction: purge, replay lookup, validation, industry existence, duplicate-edge check (`findEdge`), insert plus audit, key row. No cycle check. It is the only writer of `value_chain_link` (other `INSERT`s are table rebuilds in migrations 0019/0020/0033); MCP relays through REST (ADR-0011/0070). |
| E2 | `db/lib/value-chain-topology.ts` header and cycle throw; `python/structure_sim.py:151` | Both readers treat any cycle as fatal for the whole project. `B -> A` after `A -> B` passes the unique edge key (a different ordered pair), so one write breaks the project's topology and simulation. |
| E3 | `skills/value-chain-linkage-analysis/SKILL.md:64-66` | Two-way trade is one dominant edge, with the reverse flow kept as evidence. A reverse pair is therefore never a legitimate entry. |
| E4 | `app/web-next/prisma/schema.prisma:1436-1458` | `value_chain_link` declares only `idx_value_chain_link_project`; no `ux_value_chain_link_edge`, no `request_idempotency` model. The file is introspected (`prisma:pull`). No runtime code imports `@prisma/client` (`lint-server-boundary.ts` is the only reference), so the drift affects tooling and readers of the schema, not runtime. |
| E5 | route `value-chain-links/route.ts` 409 branch | `duplicate_link` returns only `details.existing_link_id`. |
| E6 | `app/web-next/lib/error-messages.ts`, `proxy-chain/page.tsx:94` | An unknown code falls to `linkCreateFailed` with `useErrorMessage`, and the message is resolved from `errors.codes.<code>`. |

## Decisions

### D1. Cycle rejection at write time

- **Check**: after the duplicate-edge check and before the insert, inside the same IMMEDIATE transaction, run a breadth-first search from the new edge's `to` towards its `from` over the project's links (`SELECT id, from_industry_id, to_industry_id FROM value_chain_link WHERE project_id = ?`, served by `idx_value_chain_link_project`). Edges are `from -> to`; `direction` is not read (it is a label, ADR-0209 open question 1). A reached `from` means the new edge would close a cycle. A reverse pair is the length-1 case of the same search; there is no separate rule.
- **Placement**: a pure helper `findClosingPath(edges, from, to)` in a new `db/lib/value-chain-cycle.ts` (unit-testable without a database) plus a typed `LinkCycleError` in the repository. Order is fixed: replay lookup, validation, industry existence, duplicate edge, cycle, insert. A same-pair duplicate therefore always answers `duplicate_link`, never `link_cycle`.
- **Response**: `409 link_cycle`, not 422. The request is well-formed and only conflicts with the project's current links; the same body succeeds if a link on the path is later retired. The same reasoning already gives `duplicate_link` 409. Message: "This link would close a cycle in the project's value chain; nothing was stored."
- **Details**: `details.cycle_industry_ids` (the closed path in order, starting and ending with the new edge's `from`: `[from, to, ..., from]`; a reverse pair gives `[A, B, A]`) and `details.cycle_link_ids` (ids of the existing links on `to -> ... -> from`, in order). BFS returns a shortest path, so the output is deterministic for a given graph if neighbours are visited in `id` order. Both lists contain only ids the caller can already read through `GET .../value-chain-links` for the same project, so no new exposure.
- **Idempotency**: a rejection throws inside the transaction, so it rolls back and no key row is written (as for every other failure). A replay of an earlier success returns at the lookup step and never re-runs the check. The client settles its key on 409 (`shouldSettleAfterFailure`), which is correct: the same body would be refused again.
- **Audit**: none. No state changes (ADR-0209 D6, ADR-0012 untouched).
- **Cost bound**: one indexed query plus O(V + E) in memory per create, under the write lock. Projects hold tens to low hundreds of judged links; even 5,000 edges is a few milliseconds. No cap is added; revisit only if a project exceeds about 10,000 links.
- **Existing data**: the check only refuses new cycles. A project that already holds a cycle keeps it (readers already fail on it); the BFS uses a visited set, so it terminates. The production check of 2026-12-09 found zero rows; the read-only pre-release query for `0204` is extended with a cycle query (dba), reporting only.
- **ADR-0210 interaction**: when the supersede path lands, the edge query uses the same shared live predicate as the readers (`superseded_by IS NULL`). Revise keeps endpoints immutable and retire only removes an edge, so neither can create a cycle; only create needs the check. The ADR-0210 PR adds one test: a superseded `B -> A` does not block `A -> B`.
- **Client**: no new page text key and no change to `describeLinkFailure`. `link_cycle` takes the existing fallback (kind `error`, `linkCreateFailed`, `useErrorMessage: true`), which shows the localized `errors.codes.link_cycle`. The intent is an error: the person's goal is not met and the existing chain already runs the other way. New keys, en and ko:
  - en `errors.codes.link_cycle`: "This link would close a cycle: the existing links already lead from the second industry back to the first. Nothing was stored. Record two-way trade as one main link and keep the reverse flow as evidence."
  - ko `errors.codes.link_cycle`: the ko copy in `app/web-next/locales/ko.json` carries the same four-part meaning as the en copy (adding this link would create a cycle; an existing link already runs from the second industry to the first; nothing was saved; record a two-way trade as one primary link and keep the opposite flow as evidence).
  - Naming the path industries in the form is deferred (it needs a new page key with a list parameter).
- **Contract docs**: `docs/architecture/openapi.yaml` (POST `value-chain-links` description and a `409 link_cycle` response with the two `details` fields) and `docs/architecture/api-spec.md` §9.1 table (one new row). `tests/unit/openapi.test.ts` stays green. MCP `record_chain_link` relays the envelope; no MCP change.
- **ADR**: no new ADR. The rule is a write validation, not a schema, auth or MCP-scope change; it is the follow-up ADR-0209 already lists. PM may add an implementation note to ADR-0209.

### D2. Prisma schema alignment

- Regenerate by introspection against a **throwaway** SQLite file built by applying `db/migrations` in order (temporary `DATABASE_URL`), never the dev or production database. Expected result, and the only hunks accepted:
  - `value_chain_link`: `@@unique([project_id, from_industry_id, to_industry_id], map: "ux_value_chain_link_edge")`
  - new `model request_idempotency` with the eight columns of `0203`, `@@id([actor_user_id, operation, idem_key])` and `@@index([expires_at], map: "idx_request_idempotency_expires")`.
- If the pull shows any other difference, do not absorb it: hand-apply only the two hunks above and list the remaining drift in the PR for data-architect to triage separately.
- `prisma generate` output is not committed (default output under `node_modules`; there is no runtime consumer). Migrations are unchanged.
- **Verification**: the PR records the introspection diff. A new static test (`tests/unit/prisma-schema-alignment.test.ts`) asserts both declarations exist with their exact `map` names, so a future pull that drops them fails CI. A full automated pull-and-diff gate is out of scope (it needs the Prisma CLI in CI); it is a follow-up for release-engineer. The ADR-0210 PR re-pulls, because its partial live index (`partialIndexes` preview is already enabled) replaces `ux_value_chain_link_edge`.

### D3. Richer `409 duplicate_link`

- `findEdge` selects `id, direction, assessed_at`; `DuplicateLinkError` carries all three, including the backstop (raced) path. `details` becomes `{ existing_link_id, existing_direction, existing_assessed_at }`: flat and additive, so `existing_link_id` keeps its contract. `existing_direction` is `"upstream" | "downstream"`; `existing_assessed_at` is the stored ISO 8601 text. After ADR-0210 these describe the live row.
- OpenAPI and api-spec: document the two new fields. The UI does not use them yet; `describeLinkFailure` ignores unknown details fields.

### D4. Tests and Preview Verification

Repository level (temporary database from migrations) and route level (existing `value-chain-links-idempotency-route.test.ts` harness with in-memory or temp databases only):

1. Reverse pair: `A -> B` then `B -> A` is `409 link_cycle`, `cycle_industry_ids = [B, A, B]`, `cycle_link_ids = [id of A -> B]`; no row, no audit entry, no key row.
2. Three-cycle: `A -> B`, `B -> C`, then `C -> A` is refused with path `[C, A, B, C]`.
3. Long chain, no false positive: a chain of 2,000 edges plus a parallel branch and a diamond (`A -> B`, `A -> C`, `B -> D`, `C -> D`) all accept; the closing edge back to the chain head is refused.
4. Same-pair duplicate still answers `409 duplicate_link` (not `link_cycle`) with `existing_link_id`, `existing_direction`, `existing_assessed_at`.
5. Idempotent replay: create `A -> B` with key K; add `B -> C`; replay K returns `200` with `idempotent_replay` (no check re-run). A `link_cycle` rejection with key K2 stores no key row; resubmitting K2 is refused again, not replayed.
6. Project isolation: `B -> A` in project P2 does not block `A -> B` in P1, and P1's error details never contain P2 link ids.
7. Helper unit tests for `findClosingPath` (empty graph, self-reachable start, deterministic shortest path).
8. Client: `describeLinkFailure({ code: "link_cycle" })` returns the fallback descriptor (kind `error`, `useErrorMessage: true`); both locale files carry `errors.codes.link_cycle` (existing locale parity test).
9. D2 static alignment test.

**Preview Verification**: start the dev server with a throwaway SQLite file (temporary `DATABASE_URL`, fresh migrations, a scratch project and three seeded industries), or stub `fetch` in the form. Submit `A -> B`, then `B -> A`, and confirm the localized error in ko and en, that the form keeps its values, and that a fresh submission of a non-cycling edge succeeds. Never against dev or production data; port 7749 is not touched.

## Choices needing the user

None. The status code (409), the details shape, the absence of a new page key and the deferred UI use of D3 fields follow from the existing ADR-0209 contract and client fallback; each is reversible without data impact.

## Risks

- **Pre-existing cycles**: the check cannot repair a project that already holds one; it relies on the read-only pre-release query (zero rows in production on 2026-12-09).
- **ADR-0210 ordering**: if the supersede path lands without applying the live predicate to the cycle query, a superseded edge would wrongly block creates. Covered by the ADR-0210 test named in D1.
- **Introspection noise**: the pull may surface unrelated drift; D2 limits the PR to the two hunks and routes the rest to data-architect.
- **Not examined**: runtime ops (no deploy, migration or scheduler change in this bundle); the cross-project graph route (`market-overview/value-chain-graph`) reads proxy links, not judged links, and is out of scope.
