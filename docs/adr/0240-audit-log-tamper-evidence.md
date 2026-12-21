# ADR-0240: Tamper-evident audit_log hash chain with optional HMAC

**Status**: Proposed — pending owner acceptance of the design (`docs/designs/2026-12-22-audit-followups-design.md`, spec `2026-12-22-audit-followups-design`). Implementation is not started by the design row.
**Date**: 2026-12-22
**Deciders**: Project owner (acceptance pending); drafted by security-engineer
**Design of record**: `docs/designs/2026-12-22-audit-followups-design.md` §4
**Related**: ADR-0012 (audit_log is append-only — FR-SEC-07), ADR-0014 (deployment and rollback discipline), ADR-0038/0040 (access control and MNPI audit), ADR-0234 (MCP contract improvements — unrelated numbering), migration `0234_audit_origin_context.sql` (additive origin columns), ADR-0211 (generated `schema.prisma` sync discipline)

## Context

`audit_log` is append-only at the database level (ADR-0012): triggers
`audit_log_no_delete` and `audit_log_no_update` abort DELETE and UPDATE for every connection
and role (FR-SEC-07). Migration `0234` added bounded nullable origin columns (`ip`,
`user_agent`, `route`, `detail`, `attempted_user_id`), central gate-refusal auditing, and the
fixed `(anonymous)` actor sentinel. The prior design and its out-of-scope list explicitly
deferred tamper-evident storage (hash chain / HMAC / external export).

Append-only triggers prove rows were not modified through normal SQL paths, but they do not
provide cryptographic evidence when someone with database-file write access or trigger-drop
privilege rewrites or deletes rows and rewrites the history consistently. The system holds
MNPI and personal data and the audit trail is the primary evidence surface for access,
gate-refusal and decision-integrity records. A tamper-evident chain must preserve existing
rows (no backfill rewrite of append-only history), work with SQLite WAL and existing
transactions, keep CLI/library callers working, and leave a verifiable, read-only inspection
path for operators.

Constraints verified on the branch:

- `appendAudit()` in `db/lib/access-control.ts` is the single production writer shape; it
  currently inserts 9 columns when origin columns exist and falls back to the legacy 5-column
  insert for pre-0234 schemas and test stubs.
- `db/client.ts` opens SQLite in WAL mode with `PRAGMA busy_timeout = 5000`; application code
  calls `appendAudit` both at top level and inside existing `db.transaction(...)` blocks
  (sometimes nested).
- Existing tests stub a 5-column `audit_log` table; eight legacy tests depend on the fallback
  insert. `GET /api/admin/audit-log` reads additive columns and must keep its response shape.
- Migration numbering: next free file after `0234_audit_origin_context.sql` is `0235`. The
  next free ADR number after `0238` was `0239`, but the parallel main delivery took `0239`
  (`0239-agent-workspace-scope-model.md`), so this ADR is numbered `0240`.

## Decision

1. **Additive migration 0235 (`db/migrations/0235_audit_log_chain.sql`).** Add nullable
   `chain_seq INTEGER`, `prev_hash TEXT` and `row_hash TEXT` to `audit_log`, plus a unique
   partial index `idx_audit_log_chain_seq ON audit_log(chain_seq) WHERE chain_seq IS NOT NULL`.
   Add the singleton table `audit_log_chain_head (id INTEGER PRIMARY KEY CHECK (id = 1),
   last_seq INTEGER NOT NULL CHECK (last_seq >= 0), last_hash TEXT NOT NULL,
   legacy_prefix_rows INTEGER NOT NULL CHECK (legacy_prefix_rows >= 0), updated_at TEXT)`
   seeded with `(1, 0, 'GENESIS', (SELECT COUNT(*) FROM audit_log), NULL)` and guarded by
   delete/singleton-insert triggers. No existing row is rewritten or backfilled; the existing
   `audit_log_no_delete` / `audit_log_no_update` triggers remain. The migration is
   `@reversible: true` at the schema level (rollback drops the triggers, head table, index and
   three columns); official rollback remains pre-migration backup restore (ADR-0014).

2. **Cost-free legacy handling and genesis.** Rows written before migration 0235 keep NULL
   chain columns. `legacy_prefix_rows` records their count at migration time as the only
   available anchor for the legacy prefix; verification reports the prefix count and never
   rewrites legacy rows. The first chained row has `chain_seq = 1` and
   `prev_hash = 'GENESIS'`; every later row's `prev_hash` is the previous row's full
   `row_hash`.

3. **`appendAudit` writes the chain atomically under SQLite concurrency.** The writer
   feature-detects the complete chain schema once per connection (`WeakMap` like the origin
   column probe). Complete schema → chained path; absent schema → existing origin/legacy
   fallback; partial schema or missing head row → fail closed (no unchained row). The chained
   path runs under `BEGIN IMMEDIATE` when the caller is not in a transaction, or a nested
   `SAVEPOINT` when already inside one. Before reading the head it updates the head row
   (`updated_at`) to acquire/verify the write lock, so concurrent connections serialize and a
   stale WAL read snapshot raises `SQLITE_BUSY_SNAPSHOT` instead of creating a fork. It reads
   `last_seq`/`last_hash`, computes `chain_seq = last_seq + 1` and the row hash, inserts all 13
   columns, and advances the head row in the same transaction/savepoint. Any failure rolls
   back both the row and head; auth-refusal failures remain swallowed by
   `recordAuthDenial` so refusal responses stay unchanged, while business-transaction callers
   fail and roll back rather than silently skipping the audit row. The unique partial index
   guards duplicate sequence numbers.

4. **Canonical payload and optional HMAC (`db/lib/audit-chain.ts`).** Hash input is the
   canonical v1 encoding of the stored row fields in fixed order
   (`id, actor_user_id, action, target, created_at, ip, user_agent, route, detail,
   attempted_user_id, chain_seq, prev_hash`) prefixed with `co-newbiz-audit-chain-v1`. Default
   unkeyed hash is `sha256:<hex>`. When a key is configured, `row_hash` is
   `hmac-sha256:<keyId>:<hex>` using HMAC-SHA256. Configuration:
   `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEYS` (optional JSON map key id → secret, authoritative when
   set; malformed map/active key missing fails closed), `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY_ID`
   (active id, default `k1`), and `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY` (single-key shorthand when
   the map is unset). No key configured is the documented fallback: unkeyed SHA-256 with a
   one-time process warning; production is expected to configure the key. Rotation keeps old
   and new ids in the map, so old rows verify with the old id while new rows use the active id.
   Secrets never appear in rows, logs, errors or verification output.

5. **Read-only verification script (`scripts/co-newbiz/verify-audit-chain.ts`).** Opens the DB
   read-only and checks: chain schema presence; legacy NULL prefix count against
   `legacy_prefix_rows`; contiguous `chain_seq` from 1 with no duplicates/gaps; first
   `prev_hash = 'GENESIS'` and each later `prev_hash` equal to the prior `row_hash`; recomputed
   row hash for each row with the algorithm/key id encoded in the hash prefix; head
   `last_seq`/`last_hash` match the last row. Exit codes: `0` verified (unkeyed chain prints an
   informational note; `--require-hmac` makes unkeyed rows exit 2), `1` integrity/tamper/gap/
   head/legacy-count mismatch, `2` usage/configuration/schema error. `--json` prints counts,
   legacy prefix count, head digest and mismatch details (no sensitive field values) so an
   operator can copy the head digest to an off-host store; automatic external/WORM/SIEM export
   is not part of this decision.

6. **Documentation and governance updates.** Implementation regenerates
   `app/web-next/prisma/schema.prisma` with `bun run db:prisma-sync` (never hand-edited),
   updates `docs/architecture/db-schema.md`, `docs/security/security-model.md` (+ Korean
   counterpart), `docs/manuals/operations-manual.md` (+ counterparts),
   `app/web-next/lib/root-env.ts`, `.env.sample`, and registers the verification script in
   `scripts/SCRIPTS.md`. This ADR is indexed as `[0240]` in `docs/adr/README.md` so the
   ADR-index completeness gate stays green.

## Consequences

- Every audit row written after migration 0235 forms one append-only hash chain; insertion
  order, row content and head state are mutually checked. Out-of-band row edits/deletes,
  inserted gaps, legacy-prefix count changes and head mismatches are detected by the read-only
  verifier.
- Pre-0235 rows stay unmodified and are honestly reported as an unverifiable legacy prefix;
  their integrity continues to rely on append-only triggers and backups.
- An unkeyed chain is tamper-evident against naive edits but recomputable by an attacker with
  database-file/trigger write access; HMAC with a server-held key raises that bar and key
  rotation is verifiable through a key map. Misconfigured HMAC settings fail closed.
- **Suffix-truncation limitation**: an attacker with database-file write access can delete a
  suffix of the chain and rewrite `audit_log_chain_head` consistently. The verifier detects
  this only against an externally anchored head digest, so operators should periodically
  capture `verify-audit-chain.ts --json` `head_seq`/`head_hash` off-host.
- Chain writes acquire a SQLite write lock for the read-head + insert + head-update unit;
  existing transactions participate through savepoints and roll back cleanly on failure.
  `busy_timeout` bounds contention; very hot concurrent append paths serialize at the head row.
- Existing 5-column/9-column fallback tests and pre-0235 backups keep working; existing
  `audit_log` readers keep their JSON shape (new columns are additive/nullable).
- No `request_id` propagation, retention-policy change, external export service, or legacy
  rewrite is introduced.

## Alternatives rejected

- **Backfill chain columns onto legacy rows in migration 0235**: violates ADR-0012's
  append-only evidence and would silently rewrite history; rejected in favour of an explicit
  legacy prefix count.
- **Database trigger computing hashes**: SQLite has no built-in SHA/HMAC; JS user-defined
  functions are connection-local and unavailable to external tools/backups, so a trigger would
  fail on connections without the callback. Application-level hashing in the single writer is
  portable to every caller.
- **Per-connection in-memory lock only**: does not serialize separate processes (server,
  job-worker, CLI). Using SQLite's write transaction/head-row lock covers all connections.
- **A separate chain ledger table instead of columns on `audit_log`**: splits a row's hash
  input across tables and requires extra joins/locks; nullable additive columns keep one row
  as the evidence unit and preserve legacy rows.
- **Require the HMAC key unconditionally at write time**: would stop audit writes and app
  operation in dev/CI or before key provisioning; the chosen fallback warns once and lets
  verification/`--require-hmac` enforce deployment posture, while malformed partial config
  still fails closed.
- **Rewrite legacy rows or treat missing chain columns as an error for old backups/tests**:
  breaks restore compatibility and the eight 5-column stub suites; feature-detection with
  fail-closed partial schemas is the bounded compromise.
- **External WORM/SIEM export/notarization in this change**: requires an external service and
  credentials; the read-only verifier's head digest provides a manual anchoring path now and
  the chain schema does not need to change for a later exporter.

## Verification

Implementation acceptance requires:

- `tests/unit/migration-0235-audit-log-chain.test.ts`: reversible header/rollback drops
  triggers/table/index/columns; additive apply preserves pre-existing rows and seeds the head;
  append-only triggers remain effective; fresh `runMigrations` applies 0235 with clean
  `PRAGMA foreign_key_check`.
- `tests/unit/audit-chain.test.ts`: genesis/sequence/hash determinism, sanitized origin fields
  included, HMAC config/rotation/unkeyed fallback/fail-closed malformed config, legacy
  fallback on 5-column stubs, transaction rollback and nested savepoint consistency,
  two-connection serialized appends, tamper/gap/head/legacy-count detection via the verifier.
- `tests/unit/verify-audit-chain.test.ts`: read-only CLI exit codes 0/1/2 and JSON output.
- `bun run db:prisma-sync` + `bun run db:prisma-check`; existing `prisma-schema-structure` and
  audit/migration suites green; `bun run test:unit` passes.
- `bun scripts/co-newbiz/verify-audit-chain.ts --db-path <temp-db> --json` reports a valid
  chain after app-running writes, exits 1 on a tampered throwaway copy, and exits 2 on a
  missing key for an HMAC row or when `--require-hmac` is set on an unkeyed chain.
- ADR-index completeness gate (`scripts/co-newbiz/audit-variant.ts`) passes with this ADR
  indexed in `docs/adr/README.md`.
- Operators periodically record the verified `head_seq`/`head_hash` off-host to anchor the
  chain against suffix truncation; `docs/security/security-model.md` and the operations manual
  state this limitation and recommendation.
