---
lang: en
date: 2026-12-09
status: implemented
owner: platform-lead (design), data-architect (schema review), dba (migration and production check), backend-engineer (API), frontend-engineer (client), security-engineer (replay-scope review), pm (dispatch)
related: docs/adr/0209-server-side-duplicate-protection.md, docs/designs/2026-12-09-note-line-and-double-submit-design.md, ADR-0002, ADR-0005, ADR-0011, ADR-0012, ADR-0014, ADR-0025, ADR-0054, ADR-0056, ADR-0069, ADR-0070
spec: 2026-12-09-server-side-idempotency-design
---

# Design — Server-Side Duplicate Protection for Two POST Routes

> **Approval**: Decisions D1-D10 and ADR-0209 approved by the user on 2026-12-09. PR A (#1064) and PR B (#1065) are merged; status is `implemented`. See "Implementation status (2026-12-09)" at the end.

> **Production check**: see "Production check result (2026-12-09)" below. The text of this design was written before that check; the dev DB had been checked read-only earlier (tables empty).

## Problem

`POST /api/projects/[id]/value-chain-links` and `POST /api/projects/[id]/target-costing` insert a fresh ULID row on every request. PR #1063 (`app/web-next/lib/submit-guard.ts`, design `2026-12-09-note-line-and-double-submit-design.md`) stops a double click inside one form instance. It cannot stop:

- a second browser tab submitting the same form,
- a person clicking again after a lost response (the first request committed, the browser saw a network failure),
- an MCP agent or script retrying a write after a timeout (MCP calls the same REST route, ADR-0011/0070).

All evidence below was read at `f041385d`.

### Evidence

| # | Anchor | Finding |
|---|---|---|
| E1 | `app/web-next/app/api/projects/[id]/value-chain-links/route.ts:21-71` | POST validates, calls `createValueChainLink`, returns `201 { link }`. No duplicate check. |
| E2 | `db/repositories/value-chain-link.repository.ts:91-115` | Inserts a new ULID row (`:103-110`), then `appendAudit(... "value_chain_link_create" ...)` (`:112`) as a **separate statement outside a transaction**. |
| E3 | `db/migrations/0011_dd_finding_and_remaining_tables.sql:39-57`, rebuilt in `0019:54-76`, `0020:39-61`, `0033:1374-1395` | `value_chain_link` has only `idx_value_chain_link_project(project_id)`. No unique key, no `superseded_by` column. |
| E4 | `app/web-next/app/api/projects/[id]/target-costing/route.ts:26-84`, `app/web-next/lib/target-costing.ts:111-145` | POST computes the gap and inserts one `target_costing_analysis` row. **No `audit_log` entry is written.** |
| E5 | `db/migrations/0115_target_costing_analysis.sql`, `0116` | One row per analysis run by design; `idx_target_costing_project(project_id, created_at DESC)`. GET reads only the latest row (`lib/target-costing.ts:147-152`). |
| E6 | `db/lib/value-chain-topology.ts:29-50` | Edges are `from -> to`; `direction` is selected but never used. |
| E7 | `db/lib/structure-simulation.ts:203-206`; `python/structure_sim.py:126-131` | Every row is passed to the propagation engine as a link; `direction` is not even selected. The Python engine does **not** treat a duplicate as a second propagation path: it fails with `ValueError: duplicate value_chain_link rows for A -> B - each ordered pair must appear once`. A duplicate row therefore breaks the simulation instead of doubling a path. |
| E8 | `db/lib/snapshot-filler.ts:266-305`, `docs/decisions/market-thresholds.md` D-M-MKT-6 §2 | Max HHI and worst-of switching grade across all rows, upstream and downstream pooled. Exact duplicates are harmless here, but a **revised** row (lower HHI after better evidence) never wins against the old row: revision by append is silently ignored. |
| E9 | `app/web-next/app/api/market-overview/industry/[industryId]/route.ts:462` | The only delete path: deleting an industry cascades `DELETE FROM value_chain_link`. The table is not append-only. |
| E10 | `db/migrations/0021_project_industry_binding.sql:22, 65-67`; ADR-0054 / ADR-0056 | The repo's established supersede pattern: `superseded_by` self-FK plus a partial unique live index `WHERE superseded_by IS NULL`. |
| E11 | `app/web-next/lib/api.ts:66-107, 109-120` | The client never retries a non-GET (`:85`); `api.post(path, body)` has no way to pass a header. |
| E12 | `app/web-next/lib/auth.ts:147-167` | Cookie mutations need a same-origin `Origin` and the double-submit `X-CSRF-Token`; bearer mutations need the `write` scope. Both checks run inside `authenticate()`, before any handler logic. |
| E13 | `db/migrate.ts:206-226`, `app/web-next/instrumentation.ts:94-104, 199` | Boot applies pending migrations in filename order, each in its own transaction. The **first** failing migration aborts the loop, so it and every later migration stay pending. The error is caught and logged as `database bootstrap failed`; the server still starts. |
| E14 | `docker/entrypoint.sh` | The container copies the DB to `./backups/pre-deploy-<stamp>.db` before boot (ADR-0014 backup step). |
| E15 | `db/migrations/0132:43-47`, `0137` header | Precedent for a CHECK-guarded temp-table assertion that aborts a migration, and for a `ROLLBACK-SQL-BEGIN/END` block. |
| E16 | `app/web-next/app/api/brownfield/targets/[targetId]/route.ts:130-141`; `lib/dd-target.ts:128-152` with `app/api/projects/[id]/dd/targets/route.ts:37-55` | Precedents: a duplicate is `409` with `details.existing_<x>_id`; an idempotent repeat is `200` with a flag (`already_open`), a first create `201`. |
| E17 | `tests/unit/snapshot-filler.test.ts` (16 `insertLink` calls), `rule-assessment.test.ts` (2), `migration-0019.test.ts`, `migration-0020.test.ts` | Fixtures insert several `value_chain_link` rows on the **same** `(project, industryA, industryB, upstream)`. They break under any unique edge key. |

### Finding outside this scope (reported, not fixed here)

`resolveChainTopology` (`db/lib/value-chain-topology.ts:49-50`) counts the in-degree on `from_industry_id` instead of `to_industry_id`. Probed against an in-memory scratch database (no project DB touched): a single edge `A -> B` throws `cycle detected (1 unresolved nodes)`, and so does `A -> B -> C`. The topology route therefore fails for every project with at least one link. With the in-degree corrected, an exact duplicate edge is balanced in Kahn's algorithm (counted twice, decremented twice), so layering would survive duplicates, but the returned `links` list would still show the edge twice. The fix is a separate change for `backend-engineer` (the resolver has no test today). It does not change the recommendation below, because E7 and E8 stand on their own.

## Scope

### In scope

1. A unique edge key on `value_chain_link` with an application-level duplicate check (D1).
2. An optional `Idempotency-Key` request header on both POST routes, stored server-side with a TTL (D2, D3).
3. The response contract for replay, duplicate and key misuse (D4).
4. Two migrations with reversible metadata, a fail-safe pre-check and a documented production read-only check (D6).
5. The client sending the key from the existing submit flow (D7).
6. Tests, preview verification, rollout order (D8–D10).

### Out of scope

- An edit or supersede path for `value_chain_link` (follow-up; D1 makes it necessary).
- The topology resolver defect above.
- Adding an `audit_log` entry to target-costing writes (follow-up for `security-engineer`, see D5).
- MCP tools sending a key (follow-up; the header is optional, so MCP keeps working unchanged).
- Any data deletion, in the migration or anywhere else.

## Decisions

### D1 — `value_chain_link`: unique key on `(project_id, from_industry_id, to_industry_id)`, without `direction` (recommended; needs judgement)

**Why a business key at all.** For every consumer a second row on the same edge is never extra information. It is either a duplicate (E7: the simulation fails on the duplicate pair; E1 table shown twice) or a revision that the consumers misread (E8: worst-of keeps the old value). A unique key protects consumers from every writer: the web form, MCP, CLI scripts and future code, with or without an idempotency key. An idempotency key only protects callers who send one. E7 further supports D1: because `python/structure_sim.py` refuses duplicate ordered pairs outright, a duplicate row that reaches the simulation is a hard failure, so refusing it at write time is the only safe place to stop it.

**Why not `direction`.** The brief proposed `(project_id, from, to, direction)`. No consumer reads `direction` as part of the edge identity: topology and simulation use `from -> to` only (E6, E7), and the filler pools both directions (E8). Two rows `(A, B, upstream)` and `(A, B, downstream)` would therefore still be a duplicate ordered pair, which the simulation rejects (E7). Including `direction` in the key would leave exactly that hole open. If `direction` has an independent meaning (two distinct relationships between the same ordered pair), the key must include it; I found no code or decision record that gives it one. This is the one point that needs judgement from `data-architect` and `quant-methodologist`; the production check (D6) counts both definitions so the decision can rest on data.

**Can a legitimate analyst revision of the same edge exist?** Yes, analytically: better evidence changes an elasticity or a grade. Today there is no edit or supersede path, so the only way to "revise" is to append, and E8 shows that an appended revision is ignored by the RAG filler and makes the simulation fail (E7). Blocking the append is therefore not a regression; it turns a silent misreading into a visible `409`. The proper revision path is the repo's own supersede pattern (E10: `superseded_by` plus a partial unique live index). That is a follow-up design. When it lands, the full unique index from this design is dropped and recreated as `... WHERE superseded_by IS NULL`, which is a cheap, index-only migration.

**Versioning rules respected.** ADR-0005 (run-based versioning) governs `run`/`run_input` (`db/lib/versioning.ts`), not judged links; `value_chain_link` is not a run artefact. ADR-0012 governs `audit_log` only, and this design never deletes or updates an audit row. ADR-0002 is respected: plain `INSERT`, no `INSERT OR REPLACE`, ISO-8601 text dates.

**Implementation shape.** The repository checks for a live row on the key inside the write transaction and throws a typed `DuplicateLinkError(existingId)`. The unique index is the backstop for any race or any other writer; a `UNIQUE constraint failed: value_chain_link...` from SQLite is mapped to the same error. The insert and its `audit_log` entry move into one transaction (fixes E2).

Rejected: unique key including `direction` (leaves the duplicate-ordered-pair hole); no business key and idempotency key only (protects only callers that send a key; MCP and scripts would still duplicate).

### D2 — Idempotency-Key header on both routes; required semantics, optional presence (recommended)

- **Header**: `Idempotency-Key` (the name used by the IETF HTTPAPI draft). Optional: absent means today's behaviour plus D1. Format `^[A-Za-z0-9_-]{16,128}$` (a `crypto.randomUUID()` value fits); anything else is `400 invalid_idempotency_key`.
- **`value_chain_link`**: D1 already prevents duplicates, so the key's only job here is to tell "my own retry" (200 replay) apart from "someone already registered this edge" (409). The shared helper makes this one extra call.
- **`target_costing_analysis`**: append-only history by design (E5). Two analyses with the same inputs at different times are legitimate, so **no business key**. The idempotency key is the only server-side protection. Two different tabs produce two different keys and therefore two rows; that is accepted, because each is a separate human action and GET shows the latest.
- Rejected for target costing: a heuristic ("identical to the latest row within N seconds") — it would silently swallow a deliberate re-run and has no principled N.

### D3 — Key storage: a new table `request_idempotency`, scoped per actor, 24-hour TTL (recommended)

```sql
CREATE TABLE request_idempotency (
  actor_user_id TEXT NOT NULL,
  operation TEXT NOT NULL,          -- 'value_chain_link.create' | 'target_costing.record' (validated in code)
  idem_key TEXT NOT NULL,
  project_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,       -- sha256 hex of the canonical normalized input
  resource_id TEXT NOT NULL,        -- id of the row the first request created
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (actor_user_id, operation, idem_key)
);
CREATE INDEX idx_request_idempotency_expires ON request_idempotency(expires_at);
```

- **Scope per actor.** The primary key includes `actor_user_id`, so one user's key can never replay another user's result. Agents act under the calling user's identity (boundary #1), so an agent's key is scoped to that user.
- **No CHECK on `operation`.** A CHECK would force a table rebuild when a third route adopts the header (SQLite cannot alter a CHECK). The vocabulary is a code constant and is documented in `docs/architecture/db-schema.md`.
- **No foreign keys.** This is a short-lived dedupe record, not a business fact. An FK to `md_project` would make the deal-deletion playbook purge it first; an FK to the resource row is impossible across two tables. The resource row keeps its own FKs.
- **Store a reference, not the response body.** A replay re-reads the created row and renders it with the route's normal serializer. Storing bodies would copy project data (possibly MNPI-flagged) into a second table outside the membership-filtered tables, for no benefit.
- **Hash.** sha256 over the canonical JSON (sorted keys) of the **normalized** input the route passes to the repository (trimmed ids, numbers parsed), plus `project_id`. Key order and whitespace in the raw body do not matter.
- **TTL 24 hours.** Covers lost-response retries and a second tab left open over a working day. Purge is lazy and inside the same write transaction (`DELETE FROM request_idempotency WHERE expires_at < :now` first, then lookup, then insert), so an expired row can never cause a primary-key clash and no in-process timer is needed (ADR-0019).
- **ADR-0012.** Deleting expired rows here is not an audit-log deletion: this table is not an audit record. The audit record of the write remains the `audit_log` row (for links) and the resource row itself.

Rejected: keys in memory (lost on restart, wrong with more than one process); keys as a column on each resource table (two schema changes, TTL purge would mean nulling columns on business rows); storing full response bodies (see above).

### D4 — API contract (recommended)

Order inside each POST (all existing checks keep their place):

1. `authenticate()` — session or bearer, CSRF double-submit for cookies, `write` scope for bearer (E12). A request that fails CSRF never reaches idempotency logic, so a forged request cannot consume or probe a key.
2. Role (`viewer` 403) and `visibleProject` (404). Both run **before** any replay, so a user who has lost membership gets 404, not a replay of an earlier result.
3. Parse the body, read and validate the header.
4. Normalize the input (pure, no DB) and compute the hash.
5. One write transaction (`db.transaction(...).immediate()`, which `bun:sqlite` provides): purge expired, replay lookup, D1 duplicate check (links only), full validation, insert, audit (links), key row.

| Situation | Status | Body |
|---|---|---|
| First request (with or without key) | `201` | unchanged: `{ link }` / `{ analysis, threshold }` |
| Same actor, same key, same normalized input | `200` | same `data` shape as the 201, re-read from the stored row; `meta.idempotent_replay: true` (links also keep `meta.link_id`). No new row, no audit row. |
| Same actor, same key, different input | `422 idempotency_key_reused` | `error.details: { operation }`. Nothing written. |
| Same key, but the created row no longer exists (link removed by an industry cascade, E9) | `409 idempotency_resource_gone` | Nothing written; the client drops the key. |
| Link: no key or a new key, edge already exists | `409 duplicate_link` | `error.details: { existing_link_id }` (E16 precedent). Nothing written. |
| Malformed key | `400 invalid_idempotency_key` | Nothing written. |
| Existing validation errors | `400` as today | unchanged codes (`industries_required`, `invalid_direction`, `link_rejected`, `invalid_request`) |

- **Why 200 for a replay, not a byte-identical 201.** The repo's own idempotent repeat is `200` plus a flag (E16, `already_open`). A re-rendered body is not byte-identical anyway (`meta.as_of` changes), and storing the original body is rejected in D3. `lib/api.ts` treats any 2xx as success, so no caller breaks.
- **Why 409, not 200, for a duplicate edge without a matching key.** The caller asked to create something that already exists and may differ in elasticity or grades. Returning the existing row as success would hide that the caller's values were **not** stored.
- **Replay precedence.** A matching key replays even though the edge also exists (it is the same row). The replay lookup runs before full validation, so a replay still succeeds if, say, an industry was renamed since; it never re-validates against changed master data.
- **Envelope.** Every response uses `ok()` / `fail()` from `lib/envelope.ts`; 409 and 422 are already in `EnvelopeStatus`. No new response shape.
- **Error i18n.** Four new codes in `errors.codes` of `app/web-next/locales/en.json` and `ko.json`, resolved at the client choke point (`resolveApiErrorText`): `duplicate_link`, `idempotency_key_reused`, `idempotency_resource_gone`, `invalid_idempotency_key`. English server messages follow the route convention. Korean text is written at implementation, reviewed by `i18n-specialist`, native-Korean-first.
- **OpenAPI.** `docs/architecture/openapi.yaml` gains the optional `Idempotency-Key` header parameter and the `200`, `409`, `422` responses on both POST operations; `docs/architecture/api-spec.md` gets a short "Idempotent POST" note. The openapi/handler equality gate covers methods; it must stay green.
- **MCP (ADR-0070).** MCP relays through the same routes. Without a key MCP behaviour is unchanged, except that a duplicate link now returns 409, which the MCP relay already surfaces as a tool error.

### D5 — `audit_log` behaviour (recommended)

- Link create: the existing `value_chain_link_create` entry, now written in the same transaction as the row (fixes E2's non-atomic pair).
- Replay, 409 and 422: **no** audit entry, because nothing changed. ADR-0012 is about never deleting entries, not about logging rejected requests; the request log covers diagnostics.
- Target costing: unchanged (no entry today, E4). Whether FR-SEC-07 requires one is a separate question for `security-engineer`; listed as a follow-up so this change stays one concern.

### D6 — Migration design: two migrations, guarded, reversible, no data deletion (recommended)

Numbers are the next free ones at `f041385d` (latest is `0202`); re-check at PR time.

**`0203_request_idempotency.sql`** — additive, safe on any data.

```sql
-- @reversible: true (additive only: one new table and its index; nothing else touched.
-- Rollback drops the table; the only loss is unexpired dedupe keys, so retries within
-- 24 h of the rollback are no longer recognised. Rollback mechanism of record:
-- pre-migration backup restore, scripts/co-newbiz/restore.ts, ADR-0014.)
-- ROLLBACK-SQL-BEGIN
--   DROP INDEX IF EXISTS idx_request_idempotency_expires;
--   DROP TABLE IF EXISTS request_idempotency;
-- ROLLBACK-SQL-END
-- Pre-hook: pre-deploy backup (docker/entrypoint.sh, automatic). Post-hook: GET /api/health
-- 200; SELECT name FROM sqlite_master WHERE name = 'request_idempotency' returns one row.
```

**`0204_value_chain_link_unique_edge.sql`** — guarded; aborts instead of failing half-way.

```sql
-- @reversible: true (adds one unique index; no table, column or row is changed).
-- ROLLBACK-SQL-BEGIN
--   DROP INDEX IF EXISTS ux_value_chain_link_edge;
-- ROLLBACK-SQL-END
-- Pre-hook (MANDATORY before the release that contains this file reaches production):
--   run the read-only duplicate query Q1 of design 2026-12-09-server-side-idempotency
--   against production and record the count. Ship this file only when Q1 returns no rows.
-- If duplicates exist, the guard below aborts this migration (transaction rolled back,
-- nothing changed) and boot logs "database bootstrap failed"; this file and every later
-- migration stay pending until the duplicates are resolved by a separate, human-approved
-- data decision. This migration never deletes or merges rows.
-- Post-hook: GET /api/health 200; sqlite_master has ux_value_chain_link_edge.

CREATE TEMP TABLE _vcl_unique_precheck (
  ok INTEGER NOT NULL CONSTRAINT vcl_duplicate_edges_must_be_zero CHECK (ok = 1)
);
INSERT INTO _vcl_unique_precheck
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM value_chain_link
    GROUP BY project_id, from_industry_id, to_industry_id
    HAVING COUNT(*) > 1
  ) THEN 0 ELSE 1 END;
DROP TABLE _vcl_unique_precheck;

CREATE UNIQUE INDEX ux_value_chain_link_edge
  ON value_chain_link(project_id, from_industry_id, to_industry_id);
```

Notes:

- `CREATE UNIQUE INDEX` would also fail on duplicates, but with a generic message. The named CHECK makes the boot log say `CHECK constraint failed: vcl_duplicate_edges_must_be_zero`, which points straight at this design. The runner executes statements one by one (ADR-0163), so the guard really aborts.
- **Why two files.** E13: the first failing migration blocks every later one. Splitting means the idempotency table (and therefore target-costing protection) lands even if 0204 must be held back, and 0204 can be shipped in a later release without touching 0203.
- **The application-level duplicate check (D1) does not need the index.** If 0204 is held back, new duplicates are still refused by the repository check; only the race backstop is missing. This is the fallback that makes holding 0204 safe.
- **ADR-0014.** Both files are tagged reversible at write time; neither needs the joint release-engineer + dba sign-off reserved for irreversible migrations, but `dba` reviews both. Backup before (entrypoint, E14), health check after.

#### Production check result (2026-12-09)

On 2026-12-09 a read-only check of the production DB (container `co-newbiz-web`) found:

- 0 rows in `value_chain_link` and 0 rows in `target_costing_analysis`.
- 0 duplicate edge groups, both on `(project_id, from_industry_id, to_industry_id)` and with `direction` added.
- Highest applied migration: `0202`; `0203` and `0204` are free.

Read-only mode was confirmed only by opening the DB with `readonly: true` and issuing `SELECT` / `PRAGMA` reads only. Re-run the check before release, because the data can change between now and the deploy. With no rows, the check cannot answer whether `direction` carries independent meaning; that question stays open for data-architect and quant-methodologist.

**Production read-only check (run BEFORE the release; needs user approval because it touches the 7749 container).** Run inside the container against the live file opened read-only (`bun:sqlite` refuses writes on a read-only handle; verified on a scratch file with bun 1.4.5). It does not checkpoint the WAL and writes nothing:

```sh
docker exec co-newbiz-web bun -e '
import { Database } from "bun:sqlite";
const db = new Database("/repo/db/data/co-newbiz.sqlite", { readonly: true });
const q = (sql) => db.query(sql).all();
console.log(JSON.stringify({
  q0_totals: q("SELECT (SELECT COUNT(*) FROM value_chain_link) AS links, (SELECT COUNT(*) FROM target_costing_analysis) AS analyses"),
  q1_dup_edges_recommended_key: q("SELECT project_id, from_industry_id, to_industry_id, COUNT(*) AS n, GROUP_CONCAT(id) AS ids FROM value_chain_link GROUP BY 1,2,3 HAVING COUNT(*) > 1"),
  q2_dup_edges_with_direction: q("SELECT project_id, from_industry_id, to_industry_id, direction, COUNT(*) AS n FROM value_chain_link GROUP BY 1,2,3,4 HAVING COUNT(*) > 1"),
  q3_reverse_pairs: q("SELECT a.project_id, a.from_industry_id, a.to_industry_id FROM value_chain_link a JOIN value_chain_link b ON a.project_id = b.project_id AND a.from_industry_id = b.to_industry_id AND a.to_industry_id = b.from_industry_id WHERE a.from_industry_id < a.to_industry_id"),
  q4_tc_near_duplicates: q("SELECT a.project_id, a.id AS first_id, b.id AS second_id FROM target_costing_analysis a JOIN target_costing_analysis b ON a.project_id = b.project_id AND a.id < b.id AND a.market_price = b.market_price AND a.target_margin = b.target_margin AND a.estimated_unit_cost = b.estimated_unit_cost AND a.created_by = b.created_by AND ABS(julianday(b.created_at) - julianday(a.created_at)) * 86400 < 60"),
  q5_name_clash: q("SELECT name FROM sqlite_master WHERE name IN (\x27request_idempotency\x27, \x27ux_value_chain_link_edge\x27)")
}, null, 2));
db.close();'
```

- Q1 decides whether 0204 ships. Q2 (with `direction`) informs D1's judgement. Q3 (reverse pairs) is informational: such a pair is a cycle for topology, not a uniqueness problem. Q4 is informational only; target costing gets no unique key. Q5 must be empty.
- Fallback if the container has no `bun` on its PATH: run the same script on the host against a **copy** of the newest `./backups/pre-deploy-*.db` (state as of the last deploy, so it can under-count).
- Record only counts and ULIDs in the PR, never row content (project data may be MNPI-flagged).

**Rollback plan.**

1. Code: revert the PR(s). The routes without the header logic ignore `request_idempotency`; leaving the table in place is harmless.
2. Schema, if needed: the `ROLLBACK-SQL` blocks (drop the index; drop the table), run statement by statement with a stop-on-error runner, then delete the two rows from `schema_migrations` so a re-deploy re-applies them.
3. Last resort: restore the pre-deploy backup (`scripts/co-newbiz/restore.ts`, `docs/runbooks/backup-restore.md`). This loses every write since the deploy, so it needs user approval.

### D7 — Client: one key per form state, reused on retry (recommended)

- **New pure helper** `app/web-next/lib/idempotency-key.ts`: `createIdempotencySlot()` returns `{ keyFor(payload), settle() }`. `keyFor` returns the stored key when the canonical JSON of `payload` equals the stored fingerprint, otherwise a new `crypto.randomUUID()`. `settle()` clears it.
- **Per form state, not per attempt.** A key per attempt would make every retry a new request and defeat the purpose. A key per form state means: same values -> same key -> a retry after a lost response is replayed; any edited field -> new key.
- **When to settle.** After `201`/`200` (done), `409 duplicate_link`, `409 idempotency_resource_gone` and `422` (the key is spent or wrong). **Keep** the key after a network error, `invalid_response`, `5xx` or `400` (the server did not store it, or the request may have committed).
- **Integration with PR #1063.** Inside the existing `runExclusive(...)` callbacks in `app/web-next/app/projects/[id]/proxy-chain/page.tsx` (`createLink`) and `components/business-case/TargetCostingPanel.tsx` (`submit`), the slot lives in a `useRef`. The submit guard still drops same-instance double clicks; the key handles everything the guard cannot.
- **`lib/api.ts`.** `api.post(path, body, options?: { headers?: Record<string, string> })`, additive; `request()` already merges `init.headers`. No other caller changes.
- **Retries stay manual.** The client does not auto-retry a POST (E11) and this design does not add one. A person still triggers every write (boundary #2).
- **UI outcomes.** `201` -> the existing success text. `200` with `meta.idempotent_replay` -> a new "already saved, no duplicate created" success text. `409 duplicate_link` -> an informational status (not an error) naming the edge, the list reloads, the form keeps its values so the person can see what was not stored. `422`, `400`, `5xx` -> the existing error alert.

### D8 — Tests (recommended)

The repo convention for repository and route tests is a throwaway file database under `db/data/test-*.sqlite` with all migrations applied (`tests/unit/value-chain-link.test.ts`, `tests/unit/calibration-decide-route.test.ts`). In-memory databases (`new Database(":memory:")`) are used where the test exercises migration SQL directly.

| Test file | Kind | Cases |
|---|---|---|
| `tests/unit/idempotency-key.test.ts` (new) | pure | same payload -> same key; key order in payload irrelevant; changed payload -> new key; `settle()` clears; server canonical hash deterministic |
| `tests/unit/migration-0204-value-chain-link-unique.test.ts` (new) | in-memory DB | clean table -> index created, a second insert on the edge fails `UNIQUE`; seeded duplicate -> migration aborts with `vcl_duplicate_edges_must_be_zero`, no index, row count unchanged (no deletion); same `from/to` with different `direction` -> blocked (D1 as recommended) |
| `tests/unit/value-chain-link.test.ts` (extend) | repository | `DuplicateLinkError` with the existing id; insert and audit are atomic (forced audit failure leaves no row) |
| `tests/unit/value-chain-links-idempotency-route.test.ts` (new) | route (`nextRequest`) | key + same body twice -> 201 then 200 replay, one row, one audit row; same key different body -> 422, no row; no key duplicate edge -> 409 with `existing_link_id`; user B reusing user A's key -> independent; malformed key -> 400; cookie POST without CSRF header -> 403 and no key row; viewer -> 403; non-member -> 404 before replay; resource removed by industry cascade -> 409 gone |
| `tests/unit/target-costing-idempotency-route.test.ts` (new) | route | replay -> 200, one row, replay returns the original analysis even after a newer one exists; reused key different inputs -> 422; expired key (expires_at rewritten in the test DB) -> new row; no key -> two rows (history semantics kept) |
| `tests/unit/snapshot-filler.test.ts`, `rule-assessment.test.ts`, `migration-0019.test.ts`, `migration-0020.test.ts` (fixture update) | existing | give each inserted link a distinct industry pair (or project). The asserted semantics (max HHI, worst-of grade across distinct edges, CHECK enums) must not change. |

Plus `bun run typecheck:web`, `bun run lint:i18n` (four new error codes, two new success texts, both locales), `bun run design:lint`, the openapi equality gate and `bun run test`.

### D9 — Rollout order (recommended)

| Step | Owner | Gate |
|---|---|---|
| 0 | user, PM | Approve this design (D1–D10) and ADR-0209 |
| 1 | dba | Production read-only check (D6 script), **user approval required**; counts recorded in the PR |
| 2 | data-architect review, backend-engineer implements | PR A: `0203`, server helper, both routes, repository transaction, openapi/api-spec/db-schema docs, tests, fixture updates; `0204` included **only if Q1 was empty** |
| 3 | frontend-engineer | PR B (after PR A is merged, sequential branch rule): `lib/idempotency-key.ts`, `api.post` options, both forms, locale keys, preview verification |
| 4 | release-engineer, dba | Production deploy, **user approval required**: entrypoint backup, boot applies migrations, post-hooks (health, `schema_migrations`, `sqlite_master`, no `database bootstrap failed` in the boot log) |
| 5 | dba, user | Only if Q1 found duplicates: a separate remediation decision (which row survives is a judgement call on analyst records), then `0204` in a later release |

The header is optional, so PR A is backward compatible with the current client and MCP; PR B can follow at any time.

### D10 — Follow-ups kept out of this change (recommended)

1. Supersede path for `value_chain_link` (ADR-0054/0056 pattern), converting `ux_value_chain_link_edge` to a partial live index. Owner `data-architect`; needs its own ADR.
2. Topology resolver in-degree defect (see "Finding outside this scope"). Owner `backend-engineer`, with a first test.
3. `audit_log` coverage for target-costing writes (FR-SEC-07). Owner `security-engineer`.
4. MCP `record_target_costing` (and any future link tool) sending an `Idempotency-Key` per tool call. Owner `backend-engineer`.
5. Reverse-pair (cycle) validation on link create, if Q3 shows it happens. Owner `data-architect`.

## Accessibility

This is the workspace ADR-0065 Accessibility section, cited from `docs/governance/agents/execution-plan-templates.md` §5.1. The project's own `docs/adr/0065` is a different ADR.

- **Target level**: WCAG 2.1 AA. The interactions are the two existing submit buttons ("Register link", "Save gap analysis") and their feedback regions from PR #1063.
- **Status messages (4.1.3)**: a replay (`200`) and a duplicate edge (`409 duplicate_link`) are announced through the existing always-mounted `role="status"` region (`aria-live="polite"`), not `role="alert"`: the person's intent (the record exists) is satisfied, so it must not interrupt. Key misuse (`422`), validation (`400`) and server errors keep the existing `role="alert"`. Each message re-mounts on a new `seq` key so a repeated outcome is announced again.
- **Not colour-only (1.4.1; Onyx P5)**: the replay text says in words that the earlier attempt was saved and no duplicate was created; the duplicate text names the two industries and says nothing new was stored. Each keeps the existing text prefix glyph plus the token colour (`--green-fg` for success, neutral `--muted-fg`/`--fg` for the informational duplicate, `--red-fg` for errors).
- **Error identification and suggestion (3.3.1, 3.3.3)**: `duplicate_link` tells the person that the edge already exists and that revising it is not yet supported; `idempotency_key_reused` (rare: values changed while a key was held) tells them to submit again.
- **Focus (2.4.3, 3.2.2)**: unchanged from PR #1063. Focus stays on the button and is restored if the browser dropped it to `body`. The list reload after a 409 does not move focus.
- **Keyboard (2.1.1)**: unchanged native buttons; Enter-to-submit in the target costing form keeps working.
- **Verification method**: `bun run lint:i18n` and `bun run design:lint`; the Preview Verification steps below, including an accessibility-tree snapshot of each feedback region in the replay and duplicate states; an axe-core pass over the proxy-chain and target costing screens (`accessibility-audit` skill rules) with zero new violations on the touched nodes.

## Preview Verification

Workspace ADR-0070 (Preview Verification note): a UI change is not done until it has been seen rendered. The project's own `docs/adr/0070` (MCP enforcement point) is a different ADR.

- **Path**: the dev server on port 7748 (never 7749), driven with the Playwright browser tools, or openchrome if Playwright is unavailable. Log in as a non-viewer project member. Writes go to the dev DB only; the PR names the test project id.
- **Breakpoints**: 1280x800 and 375x812 for every step that renders feedback.

Steps:

1. **Header present.** Network capture on; register a link. The POST carries an `Idempotency-Key` header; the response is 201 and the list shows one new row.
2. **Lost response, link.** Intercept the next link POST so the request reaches the server but the browser sees a failure (Playwright `page.route`: `route.fetch()` to forward, then `route.abort()`). Expected: the error alert under the button. Remove the interception and click again without editing. Expected: the second POST carries the **same** key, returns 200 with `meta.idempotent_replay: true`, the "already saved" status shows, and the list has exactly one row for that edge.
3. **Edit after failure.** Repeat step 2's failure, change the elasticity, submit. Expected: a **different** key; the server answers 409 `duplicate_link` (the edge exists); the informational status names the edge; the form keeps the edited values.
4. **Two tabs, link.** Open the form in two tabs with the same edge. Submit in tab A (201), then tab B. Expected: tab B gets 409 and the informational status; the list in both tabs (after reload) shows one row.
5. **Lost response, target costing.** Same as step 2 on `/projects/{id}/business-case?tab=target-costing`. Expected: same key on the retry, 200 replay, the "already saved" text, and the latest-analysis table shows the original analysis once (history count unchanged).
6. **Two tabs, target costing.** Submit the same inputs in two tabs. Expected: two 201s and two history rows (accepted by design); the panel shows the latest.
7. **Accessibility tree.** `browser_snapshot` after steps 2, 3 and 5: the message sits inside the `status` region (not `alert`); after a 422 or 400 it sits in the `alert`. Focus is on the button.
8. **Keyboard.** Steps 2 and 5 repeated with Tab plus Enter only.

Evidence for the PR body: network-capture excerpts showing the header values for steps 2–5, screenshots of the replay and duplicate states at both breakpoints, the accessibility-tree excerpts, and the `lint:i18n` / `design:lint` outputs.

## Human-decision boundary

No decision surface is touched. Both writes stay person-initiated (or agent-initiated under the person's identity); nothing auto-submits or auto-retries. A replay only returns what the person's own earlier request already stored. A 409 never overwrites or merges a judged link; revising an edge stays a human act, through the follow-up supersede path. Duplicate remediation in production, if needed, is a human decision and is not part of any migration.

## Acceptance criteria

1. With the header, the same actor, key and input produce exactly one row and one (link) audit entry; the repeat returns 200 with `meta.idempotent_replay: true`.
2. Reusing a key with different input returns 422 and writes nothing; a malformed key returns 400.
3. A second link on an existing `(project_id, from_industry_id, to_industry_id)` returns 409 `duplicate_link` with `existing_link_id`, with or without a key, from web, MCP or script.
4. Without the header, target costing behaves exactly as today (one row per request).
5. CSRF, scope, role and membership checks run before any idempotency logic (route tests).
6. `0203` and `0204` carry `@reversible` metadata, `ROLLBACK-SQL` blocks and pre/post-hook notes; `0204` aborts on duplicates without changing any row.
7. The production read-only check was run with user approval before deploy, and its counts are in the PR.
8. All D8 tests pass, the four fixture files are updated without changing their asserted semantics, and `typecheck:web`, `lint:i18n`, `design:lint`, the openapi gate and `bun run test` are green.
9. Preview Verification steps 1–8 pass at both breakpoints.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Production already holds duplicate edges; `0204` aborts at boot and blocks every later migration (E13) | Low (0 rows in production on 2026-12-09; re-run before release) | Mandatory Q1 before the release; `0204` is a separate file shipped only when Q1 is empty; the D1 application check covers the gap meanwhile |
| `direction` turns out to carry independent meaning, so the recommended key wrongly refuses a legitimate pair | Low (no reader uses it) | Needs judgement from data-architect and quant-methodologist before PR A; Q2 shows whether such pairs exist |
| Analysts cannot revise an edge until the supersede path exists | Certain | 409 says so explicitly; the old append "revision" was already misread (E8); supersede is follow-up 1 |
| Existing fixtures break | Certain | Listed in D8; updated in PR A |
| Target costing still duplicates from two tabs or MCP retries without a key | Medium | Accepted for tabs (history semantics); MCP key is follow-up 4 |
| A replayed link reflects later changes to industry master data | Low | The replay renders the stored row; the row itself is unchanged |
| More than one process writes the DB (CLI scripts, a second server) | Low | The unique index and the idempotency primary key are the arbiters, not a read-then-write; immediate transactions serialise writers |
| The topology route is already broken (independent defect) | Certain | Reported as follow-up 2; out of scope |

## What needs explicit user approval

1. **ADR-0209** (DB schema change; ADRs cannot pass on AI review alone).
2. **Design decisions D1–D10**, in particular D1 (key without `direction`), D3 (new table, 24-hour TTL, per-actor scope) and D4 (200 replay, 409 duplicate).
3. **The production read-only check** (runs `docker exec` against the 7749 container, read-only handle).
4. **Applying `0203` (and `0204` if Q1 is empty) to production** (deploy).
5. **Any duplicate remediation**, only if Q1 finds rows (separate decision; nothing is deleted by this design).

## Files touched (implementation, not this design)

- PR A: `db/migrations/0203_request_idempotency.sql`, `db/migrations/0204_value_chain_link_unique_edge.sql` (if Q1 is empty), `db/lib/request-idempotency.ts` (new server helper), `db/repositories/value-chain-link.repository.ts`, `app/web-next/lib/target-costing.ts`, both route files, `docs/architecture/{openapi.yaml,api-spec.md,db-schema.md}`, `docs/adr/README.md` (index row), the tests in D8.
- PR B: `app/web-next/lib/idempotency-key.ts`, `app/web-next/lib/api.ts`, `app/web-next/app/projects/[id]/proxy-chain/page.tsx`, `app/web-next/components/business-case/TargetCostingPanel.tsx`, `app/web-next/locales/{en,ko}.json`, `tests/unit/idempotency-key.test.ts`.

## Review notes (platform-lead)

- **Surfaces examined**: API (both POST handlers, `lib/auth.ts` CSRF and scope, `lib/envelope.ts`, `lib/route.ts`, the 409/200 precedents, openapi entries), DB (all `value_chain_link` migrations, `0115/0116`, `db/migrate.ts` runner semantics, the 0132/0137 guard precedents, the 0021 supersede pattern, every writer and reader of both tables), UI (the two submit flows from PR #1063, `lib/api.ts`), ops (`docker/entrypoint.sh`, `docker-compose.yml`, `instrumentation.ts` boot migration handling, the deployment and backup runbooks).
- **Not examined**: the MCP relay's error mapping for 409/422, and runtime behaviour on port 7749.
- **Verified**: by reading code at `f041385d`, every anchor in the evidence table. By running code: `bun:sqlite` read-only handles refuse writes and `transaction().immediate` exists (bun 1.4.5, scratch file); the topology resolver throws on a single acyclic edge (in-memory scratch DB, no project DB touched).
- **Could not verify**: whether production holds duplicates at release time (0 rows on 2026-12-09, re-run before release); whether `direction` has a meaning no code expresses; whether `bun` is on the container's PATH for the D6 script (fallback given). Noticed, not verified: `0115` declares `gap_ratio REAL NOT NULL`, while `recordTargetCostAnalysis` writes `null` when the ratio is infinite (allowable cost zero), which would surface as a 500 unless validation prevents that input.
- **Needs judgement (user / domain owners)**: D1 key definition (data-architect, quant-methodologist); D3 TTL length; whether the 409 for a duplicate edge should keep or clear the form (frontend-engineer, ux-designer-agent).

## Implementation status (2026-12-09)

Status: implemented. Both PRs are merged (merge commits `53bc32ce` and `91512fa6`).

- **PR A (#1064)**: migrations `0203` and `0204`, plus the server routes (idempotency helper, both POST handlers, repository and target-costing changes).
- **PR B (#1065)**: the client idempotency-key helper, the `api.post` headers, and the `request()` header-merge fix.
- **Production check**: the read-only check ran on 2026-12-09; its result is recorded in "Production check result (2026-12-09)" above.
- **Dev database**: migrations `0203` and `0204` were applied to the dev DB on 2026-12-09.

### Open items

- (a) ADR-0209 open item: data-architect and quant-methodologist confirmation of dropping `direction` from the unique key is still pending.
- (b) Target-costing `gap_ratio NOT NULL` case: resolved by rejecting `market_price <= 0` with a 400 validation error, with no schema change. Decided 2026-12-09.
- (c) The 409 `duplicate_link` info text does not name the edge or say that nothing new was stored. `idempotency_resource_gone` shows as an error alert. UX decision pending.
- (d) The real-server replay (200) and 409 paths were verified only by in-memory route tests, not in a browser.
- (e) Dev static chunk caching quirk: `max-age=14400` with stable chunk names can show stale UI after a restart until a hard refresh.
