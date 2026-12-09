---
lang: en
---

# ADR-0209: Server-side duplicate protection for judged value-chain links and target-costing records

- Status: Accepted (2026-12-09, approved by the user)
- Date: 2026-12-09
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (final human review)
- Reviewers: platform-lead (author, technical review); data-architect (schema and key definition); dba (migration and production check); security-engineer (replay scope); backend-engineer, frontend-engineer (implementation)
- Design of record: `docs/designs/2026-12-09-server-side-idempotency-design.md` (spec `2026-12-09-server-side-idempotency-design`)
- Related: ADR-0002 (portability), ADR-0005 (run versioning, not affected), ADR-0011/ADR-0070 (MCP relays through REST), ADR-0012 (audit log append-only), ADR-0014 (migration discipline), ADR-0025 (value-chain vs proxy coefficients), ADR-0054/ADR-0056 (supersede pattern), ADR-0069 (Next.js route handlers and envelope)
- ADR trigger: DB schema change (new table, new unique index), per `docs/context.md` schema-governance baseline and `docs/adr/README.md` trigger list

## Context

`POST /api/projects/[id]/value-chain-links` and `POST /api/projects/[id]/target-costing` insert a new row on every request. The client-side submit guard (PR #1063) stops double clicks within one form, but not a second tab, a click after a lost response, or an MCP/script retry.

- `value_chain_link` has no unique key (only `idx_value_chain_link_project`). Its readers treat every row as an edge `from -> to`: the structure simulation propagates each row (`db/lib/structure-simulation.ts:203-206`), and the RAG snapshot filler takes the maximum HHI and worst-of grade across rows (`db/lib/snapshot-filler.ts:266-305`, D-M-MKT-6). A duplicate row makes the structure simulation fail (`python/structure_sim.py:126-131` raises on a repeated ordered pair); an appended "revision" never wins against the old row. No reader uses `direction` as part of the edge identity.
- `target_costing_analysis` is an append-only history by design (one row per analysis run, migration 0115); the GET shows the latest row.
- `createValueChainLink` writes the row and its `audit_log` entry as two statements outside a transaction.
- Boot applies migrations in order and the first failure blocks every later migration (`db/migrate.ts`, `app/web-next/instrumentation.ts`), so a migration that may meet unexpected production data must fail safely and be isolated.
- A read-only check of the production database on 2026-12-09 found no rows in either table and no duplicate edges (highest applied migration `0202`); it is re-run before release.

## Decision

1. **Unique edge key on `value_chain_link`**: `(project_id, from_industry_id, to_industry_id)`, enforced by an application check inside the write transaction (typed duplicate error carrying the existing id) and by a unique index `ux_value_chain_link_edge` as the backstop. `direction` is **not** part of the key, because no reader treats it as part of the edge identity; data-architect and quant-methodologist confirm this before implementation. When a supersede path for links is introduced (ADR-0054/0056 pattern), the index becomes a partial live index `WHERE superseded_by IS NULL` under that later ADR.
2. **No business key on `target_costing_analysis`.** Identical inputs at different times remain legitimate history rows.
3. **Optional `Idempotency-Key` request header** on both POST routes (`^[A-Za-z0-9_-]{16,128}$`; malformed: `400 invalid_idempotency_key`). Absent header: unchanged behaviour (plus decision 1 for links).
4. **Key storage**: new table `request_idempotency` (`actor_user_id`, `operation`, `idem_key`, `project_id`, `request_hash`, `resource_id`, `created_at`, `expires_at`; primary key `(actor_user_id, operation, idem_key)`; index on `expires_at`; no foreign keys; no CHECK on `operation`, whose vocabulary is a code constant). Keys are scoped per actor. The hash is sha256 over the canonical normalized input plus project id. TTL is 24 hours with a lazy purge inside the same write transaction. Only a reference to the created row is stored, never a response body. This table is a short-lived dedupe record, not an audit record; purging it does not touch ADR-0012.
5. **Response contract** (envelope `ok()`/`fail()` per ADR-0069): first request `201` (unchanged body); same actor, key and input `200` with the same `data` shape re-read from the stored row and `meta.idempotent_replay: true`; same key with different input `422 idempotency_key_reused`; the replayed row no longer exists `409 idempotency_resource_gone`; existing edge without a matching key `409 duplicate_link` with `details.existing_link_id`. Authentication, CSRF double-submit, bearer `write` scope, role and project visibility all run before any replay. New error codes are localized in `errors.codes` (en, ko). OpenAPI documents the header and the `200`/`409`/`422` responses.
6. **Audit**: the link create entry is written in the same transaction as the row. Replays, `409` and `422` write no audit entry (no state change). Target-costing audit coverage is out of scope and referred to security-engineer.
7. **Migrations** (ADR-0014): `0203_request_idempotency.sql` (additive, reversible) and, separately, `0204_value_chain_link_unique_edge.sql` (reversible; a named CHECK-guarded pre-check aborts the migration without changing any row if duplicate edges exist). Neither migration deletes or merges data. A documented read-only duplicate query is run against production, with user approval, before the release that contains `0204`; `0204` ships only when that query returns no rows. Rollback: revert code, drop the index and table via the files' `ROLLBACK-SQL` blocks, or, as a last resort with user approval, restore the pre-deploy backup.
8. **Client**: one key per form state (same values reuse the key, an edited field gets a new key), held in the existing submit flow; kept after network failures and `5xx`, cleared after success, `409` and `422`. No automatic retry is added; a person still triggers every write.

## Alternatives considered

- **Unique key including `direction`** — leaves a duplicate ordered pair possible for the simulation through `(A, B, upstream)` plus `(A, B, downstream)`.
- **Idempotency key only, no business key** — protects only callers that send a key; MCP, scripts and other writers could still duplicate links.
- **Unique business key only, no idempotency key** — cannot protect target costing (no business key exists) and turns a lost-response retry on links into a `409` instead of a clean replay.
- **Byte-identical `201` replay from a stored response body** — copies project data into a second, unfiltered table; `200` plus a flag matches the repo's existing idempotent-repeat precedent (`dd/targets` `already_open`).
- **Keys in memory or as columns on the resource tables** — lost on restart, or two schema changes plus TTL updates on business rows.
- **Heuristic dedupe for target costing ("same as the latest within N seconds")** — silently swallows deliberate re-runs, no principled N.
- **One migration for both changes** — a duplicate-edge abort would also block the idempotency table and every later migration.

## Consequences

- Duplicate judged links can no longer be created by any writer once `0204` is applied; before that, the application check refuses new ones.
- Analysts cannot revise an existing edge until a supersede path exists; the `409` says so. This replaces a silent misreading (worst-of keeps the old row) with an explicit refusal.
- Lost-response retries from the web client are replayed safely on both routes; two tabs on target costing still produce two history rows (accepted).
- Four existing test files that insert several links on the same edge must get distinct edges without changing what they assert.
- If production already holds duplicate edges, `0204` is held back and a separate, human-approved remediation decision is needed first.
- MCP behaviour is unchanged without a key, except that a duplicate link now returns `409`; sending a key from MCP tools is a follow-up.
- Not affected: ADR-0005 run versioning (judged links and target-costing rows are not run artefacts); ADR-0012 (no audit row is updated or deleted); ADR-0025 (no coefficient is shared with `proxy_link`).

## Open questions for PM

1. Closed (2026-12-09). Confirmed by data-architect (0204 stays as merged; `direction` is a point-of-view label, not part of the fact) and by quant-methodologist (`direction` carries no independent analytical meaning; `python/structure_sim.py` lines 124-130 rejects a repeated ordered pair, which is the binding reason). `direction` stays out of the unique key; the column's definition is tracked separately. Follow-ups raised:
   - Reverse pairs and cycles are not rejected at write time; the check is to be added in the write path.
   - Prisma schema drift: the Prisma schema declares no unique constraint and no `request_idempotency` model.
   - The production read-only duplicate check must be re-run right before the release that contains `0204`.
   - `409 duplicate_link` should return the existing row's `direction` and `assessed_at`.
2. Approve the production read-only duplicate check and, separately, the production deploy of `0203`/`0204`.
3. Confirm the 24-hour key TTL.
