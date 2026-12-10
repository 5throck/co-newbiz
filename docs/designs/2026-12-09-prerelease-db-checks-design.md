---
lang: en
date: 2026-12-09
status: approved
owner: release-engineer (design, runbook wiring), dba (check content, production run), backend-engineer or automation-engineer (script and tests), data-architect (drift hook interface), pm (dispatch)
related: docs/adr/0209-server-side-duplicate-protection.md, docs/adr/0014 (deployment and rollback discipline), docs/designs/2026-12-09-server-side-idempotency-design.md, docs/designs/2026-12-09-link-write-path-protection-design.md, docs/designs/2026-12-09-prisma-schema-drift-design.md, docs/runbooks/deployment.md, docs/runbooks/backup-restore.md
spec: 2026-12-09-prerelease-db-checks-design
---

# Design: Pre-release read-only DB checks (ADR-0209 follow-up)

> **Approval (2026-12-10)**: The user asked to proceed with wiring the check into `scripts/deploy-web.ts` and the runbooks. That request approves U3 (the opt-in `--require-prerelease-evidence` flag) and the wiring scope in D6. U1 and U5 (production runs) remain separate explicit approvals; U2 and U4 are as implemented in the script. Status stays `approved` until the wiring merges; it is not `implemented`.

> **Scope**: a repeatable read-only check script plus its runbook wiring, so the production duplicate check required by ADR-0209 (and the cycle query added by the write-path design) is a command with a fixed output, not a pasted snippet. No migration, no schema change, no route. This design touches no database.

## Problem and evidence

| # | Anchor | Finding |
|---|---|---|
| E1 | idempotency design D6 | The production read-only check exists only as an inline `docker exec bun -e` snippet inside a design doc. It runs `SELECT`s that return row ids (`GROUP_CONCAT(id)`, project ids), and each run is hand-copied. |
| E2 | idempotency design E13, `db/migrate.ts` | The first failing migration aborts the boot loop; it and every later migration stay pending while the server keeps serving. A guarded `0204` therefore fails silently from a user's point of view. |
| E3 | link write-path design D1, "Existing data" | Write-time cycle refusal blocks only new cycles. An existing cycle is already fatal for topology and `python/structure_sim.py`, and nothing detects it. The design assigned a cycle query to the pre-release check (dba). |
| E4 | `docs/runbooks/deployment.md` §1, §3, §8 | The release checklist has no DB-state step. Backup is automatic in `docker/entrypoint.sh` (copy to `/backups/pre-deploy-<ts>.db` on start); health check follows in `scripts/deploy-web.ts`. |
| E5 | `docker/Dockerfile` lines 39-40, 77-78 | `db/` and `scripts/` are copied into the runtime image, so a script under `scripts/` and the helper `db/lib/value-chain-cycle.ts` are present in the container once the image carries them. A pre-release run against the CURRENT (old) container cannot use a script that is not yet in the old image. |
| E6 | `db/lib/value-chain-cycle.ts` | `findClosingPath(edges, from, to)` is pure and cycle-safe (visited set). An existing edge lies on a cycle exactly when `findClosingPath(edgesWithoutThisEdge, from, to)` is non-null, so existing cycles can be found without a second algorithm. |

## Decisions

### D1. Script `scripts/co-newbiz/prerelease-db-check.ts` (read-only, aggregate output)

- **Location and name**: `scripts/co-newbiz/prerelease-db-check.ts`, next to `backup.ts`. Pure logic lives in `runChecks(db)` (takes an open handle, returns the report object); the CLI wrapper opens the handle, prints JSON, and sets the exit code. This keeps the fixtures test (D5) free of process spawning.
- **Read-only**: `new Database(path, { readonly: true })` (bun:sqlite refuses writes on that handle; verified in the idempotency design). Only `SELECT` and `PRAGMA` reads. No `wal_checkpoint`, no `journal_mode` change. A guard test (D5) fails if the source contains any of `INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|VACUUM|wal_checkpoint`.
- **Arguments**: `--db <path>` (required; no default and never read from the environment), `--source live|backup-copy` (required), `--migrations-dir <path>` (default the repo's `db/migrations`), `--expect-target <NNNN>` (the highest migration the release adds, e.g. `0204`; optional, enables the pending-migration verdict), `--json` (default) and `--summary` (one line per check, for terminals).
- **Not an operator "fix" tool**: it never offers or performs deletion, merge or repair.

### D2. Exact checks and output

Output is one JSON object. **Aggregate counts and fixed enum strings only: no ids, no project ids, no names, no row content**, so the whole output is safe to paste in a PR (project data may be MNPI-flagged). Where the operator needs to locate rows, the script prints a count and a fixed instruction to run the identifying query through dba under a separate approval (D3), never the ids themselves.

| Key | Check (reads only) | Meaning |
|---|---|---|
| `meta` | `script_version`, `db_opened_readonly: true`, `checked_at` (UTC), `source` (`live` or `backup-copy`), `source_age_hours` (for a backup copy, from the file name stamp; null for live) | A `backup-copy` result is explicitly marked as possibly stale. |
| `migrations.highest_applied` | `SELECT MAX(version-or-name) FROM schema_migrations` (the table `db/migrate.ts` writes; column name confirmed at implementation) | Compared with the release. |
| `migrations.pending` | migration files in `--migrations-dir` with no `schema_migrations` row; count and the file numbers only | Pending ones are expected for the release; unexpected earlier ones (a gap below the highest applied) are a hold. |
| `migrations.gap_below_highest` | count of file numbers below `highest_applied` that are not applied | Must be 0. |
| `tables.request_idempotency_present`, `indexes.ux_value_chain_link_edge_present` | `sqlite_master` name lookups | Already-present means a prior partial deploy or a manual change; investigate before shipping. |
| `counts` | `value_chain_link`, `target_costing_analysis`, `request_idempotency` (null when absent) row counts | Context only; 0 and 0 on 2026-12-09. |
| `duplicate_edges.by_ordered_pair` | groups `GROUP BY project_id, from_industry_id, to_industry_id HAVING COUNT(*) > 1`: group count and total rows in those groups | **The 0204 gate** (same predicate as the migration guard). |
| `duplicate_edges.with_direction` | same with `direction` added: group count | Informational; informs the `direction` question only when rows exist. |
| `reverse_pairs` | count of project/ordered-pair pairs where both `A->B` and `B->A` exist | Informational; each is also a cycle, so it appears in `cycles` too. |
| `cycles.projects_with_cycle`, `cycles.edges_on_cycle` | for each project, load its edges and call the shared `findClosingPath` from `db/lib/value-chain-cycle.ts` per edge (edge removed from the set, endpoints as `from`, `to`); counts only | **Cycle gate** (D4). No second cycle algorithm; any future live-predicate change (ADR-0210 `superseded_by IS NULL`) must be applied by loading edges through one shared query helper, listed as a follow-up in the PR that lands ADR-0210. Cost O(E x (V+E)) per project, trivial at tens to hundreds of links. |
| `target_costing.gap_ratio_null` | `COUNT(*) WHERE gap_ratio IS NULL` | `0115` declares `gap_ratio REAL NOT NULL`, so a non-zero value means schema and data disagree (idempotency design records an unverified `null` write path). Informational; a non-zero value goes to backend-engineer. |
| `verdicts` | `ship_0204`: `go` / `hold` / `unknown`; `reasons`: fixed enum list | See D4. |

- **Exit codes**: `0` all gates pass (`ship_0204: go`); `1` at least one gate fails (`hold`); `2` the check could not run to completion (cannot open DB, table `value_chain_link` or `schema_migrations` missing, unreadable migrations dir, backup-copy source stale beyond the threshold in D7); `64` bad arguments. `unknown` never exits `0`.
- **Missing table**: absent `value_chain_link` is reported as `tables_missing: ["value_chain_link"]` with exit `2`, never a crash and never `go`.

### D3. How it opens the DB (and the approval rule)

Order of preference, all read-only:

1. **Live, inside the container** (preferred, it sees current data):
   `docker exec co-newbiz-web bun scripts/co-newbiz/prerelease-db-check.ts --db /repo/db/data/co-newbiz.sqlite --source live --migrations-dir /repo/db/migrations --expect-target 0204`.
   Limit (E5): the OLD running image does not contain the script until a release that includes it has been deployed once. Until then use option 2, or copy the file in with `docker cp` for the run and remove it (`docker exec ... rm`), which is a change inside the production container and so also needs approval. The recommended path is option 2 for the first run, then option 1 for every later release because the script ships in the image.
2. **Scratch copy of the newest backup, on the host** (fallback, no container contact): the file `./backups/pre-deploy-<ts>.db` plus its `-wal` and `-shm` sidecars are copied to a fresh temporary directory (never opened in place), the script runs with `--db <copy> --source backup-copy`, and the copy is deleted afterwards. Result is `source: backup-copy` and can under-count writes since that backup. To get a fresher host-side copy without touching the container's file, a verified `scripts/co-newbiz/backup.ts` run against the live volume is itself a production read and needs the same approval.
3. **Dev or scratch DB**: always allowed without approval (no production data), used for rehearsal and tests only.

**Approval rule**: any run against the live production database or inside `co-newbiz-web` needs the user's explicit approval for that run, recorded in the PR (as the idempotency design requires for its check). The option 2 copy of an existing backup file does not touch the container but the file contains production data, so keep it under the existing backup directory permissions and delete the scratch copy; no approval beyond normal operator access is needed, and its output is aggregate only. Port 7749 is not touched by any option.

### D4. What each result means for ship or hold of 0204

| Result | Decision | Next step |
|---|---|---|
| `duplicate_edges.by_ordered_pair.groups > 0` | **Hold 0204** (it would abort at boot, E2). `0203` may still ship alone, because the files are separate. | dba runs the identifying query under separate approval; a human decides the data fix (supersede or retire per ADR-0210 once it exists, or a documented manual correction). The script and the migration never delete. Re-run after the fix. |
| `cycles.projects_with_cycle > 0` | **Do not block 0204** (a cycle is not a uniqueness problem) but **flag**: topology and simulation are already failing for those projects. Open a data decision with the project owner before the release if the release also changes readers; record the count in the PR. | Reported only. Not auto-repaired. |
| `reverse_pairs > 0` | Informational, covered by the cycle result. | |
| `migrations.gap_below_highest > 0` or pending set contains numbers other than the release's own | **Hold the release**: an earlier migration is unapplied, so ordering assumptions are broken. | Investigate boot log first (`docker logs co-newbiz-web`). |
| `request_idempotency_present` or `ux_value_chain_link_edge_present` already true | **Hold**; unexpected state, the migration would hit a name clash. | dba reviews. |
| `target_costing.gap_ratio_null > 0` | Not a 0204 gate; route to backend-engineer. | |
| exit `2` (cannot run) | **Hold**: no evidence is not a pass. | Fix access, re-run. |
| exit `0` and `source: live` | **Go** for `0203` and `0204`. | Proceed to the deploy checklist. |
| exit `0` and `source: backup-copy` | **Conditional go**: acceptable only when no link writes could have happened since the backup stamp (check `source_age_hours`); otherwise get a live run. | |

### D5. Tests for the script (scratch DB fixtures, no production)

`tests/unit/prerelease-db-check.test.ts`, in-memory or temp-file SQLite built by applying the real migrations up to `0202` (and a helper that adds `0203`/`0204` where a case needs them):

| Fixture | Expected |
|---|---|
| clean (empty tables, migrations to 0202) | exit 0, `ship_0204: go`, all counts 0, `pending` lists `0203` and `0204` with `--expect-target 0204` |
| duplicate edge (two rows, same project and ordered pair, inserted before 0204) | exit 1, `by_ordered_pair.groups == 1`, `ship_0204: hold`, output contains no ids (assert no ULID pattern in the JSON) |
| duplicate differing only by `direction` | `by_ordered_pair.groups == 1`, `with_direction.groups == 0` |
| reverse pair `A->B`, `B->A` | `reverse_pairs == 1`, `cycles.projects_with_cycle == 1`, `edges_on_cycle == 2`; verdict not blocked by the cycle alone |
| 3-cycle `A->B->C->A` plus an acyclic project | `projects_with_cycle == 1`, `edges_on_cycle == 3` |
| missing table (`value_chain_link` dropped) | exit 2, `tables_missing` set, never `go` |
| migration gap (row for 0201 removed) | `gap_below_highest == 1`, hold |
| read-only guard | opening with the script's handle and attempting a write throws; source-scan test rejects write keywords and `wal_checkpoint` |
| output safety | no field other than the fixed enums and numbers; snapshot of key set |
| helper reuse | the test imports `findClosingPath` from `db/lib/value-chain-cycle.ts` and asserts the script imports that module rather than defining its own search |

**Preview Verification (never production)**: run the script with `--db` pointing at the dev database copy or a fixture file (port 7748 stack untouched, 7749 untouched, no docker), then confirm the JSON shape, exit code, and that the DB file's mtime and size are unchanged and no `-wal` growth appears. Rehearse the container path once against a throw-away container started from a locally built image (`docker run` with a scratch volume, not `co-newbiz-web`) after the script is in the image; that step is run by the operator, not by this design's author.

### D6. Where to wire it

- **Release checklist**: add one step to `docs/runbooks/deployment.md` §1 (Pre-Deployment Gate), conditional on "the release contains a migration with a guard or pre-hook": run the check (D3 option 1 or 2) and paste the JSON in the PR; ship only on `ship_0204: go` (or a recorded, human-approved decision for flagged items). Also mention it in §8 step 1 (before the entrypoint backup) and §6 (the rollback section points to D8 below). English-only; the `_ko` counterpart is updated in the same PR per the repo's counterpart rule.
- **Deploy path**: `scripts/deploy-web.ts` does **not** run the check automatically against production. It may print a reminder line ("pre-release DB check recorded? y/n") and, optionally, a `--require-prerelease-evidence <file>` flag that refuses to proceed unless a JSON file with `ship_0204: go` and `checked_at` within 24 hours exists; the file is produced by a human-approved run. No automatic production DB access, ever, from CI or the deploy script without the explicit approval.
- **ops-cadence**: the monthly recovery drill (ops-cadence section 1) gains a line: run the check against the restored scratch DB, proving the script and the restore path together.
- **CI**: CI runs only the fixtures test (D5) in the existing unit job; it never sees production.

### D7. Drift check hook point (interface only)

Prisma schema drift automation is designed separately by data-architect (`docs/designs/2026-12-09-prisma-schema-drift-design.md`). This design states only the seam:

- **Hook point**: one CI step in the same job that runs unit tests on PRs touching `db/migrations/**` or `app/web-next/prisma/schema.prisma`. It runs the drift tool against a scratch DB built from migrations and fails the PR on drift. Scratch DB only, never production.
- **Interface**: exit `0` no drift, `1` drift (human-readable diff on stderr), `2` tool error; optional `--json` with aggregate counts (`missing_in_schema`, `extra_in_schema`), no row data. The release checklist cites that CI result as evidence; this script does not call the drift tool.
- A stale-backup threshold for `backup-copy` runs (default 72 hours, flag `--max-backup-age-hours`) is part of this script, not of the drift tool.

### D8. Rollback and failure handling when 0204 aborts at boot

**What the operator sees**: the container stays up and `GET /api/health` still returns 200 (the error is caught, E2), so the deploy script's health gate passes. The signal is in `docker logs co-newbiz-web`: `database bootstrap failed` with `CHECK constraint failed: vcl_duplicate_edges_must_be_zero`. `0203` (applied earlier in the same boot, own transaction) stays applied; `0204` and every later migration stay pending. New link writes are still protected by the application-level duplicate and cycle checks; only the unique-index race backstop is missing. This is why the post-deploy step below is mandatory: a green health check is not evidence that migrations applied.

**Post-deploy verification (added to deployment.md §8 step 3)**: after `/api/health` passes, run the check again (`--expect-target 0204`) with approval and require `migrations.pending: []` and `ux_value_chain_link_edge_present: true`; or, minimum, `docker logs co-newbiz-web | grep "database bootstrap failed"` returns nothing. A pending `0204` after deploy is a failed release step, reported as such.

**Recovery order, never automatic deletion**:

1. Read the log line; confirm it is the guard (not a different failure).
2. Do nothing destructive. The state is consistent: nothing changed in `value_chain_link`.
3. Choose with the user: (a) **fix the data**: dba runs the identifying query under approval, a human decides which rows stay (supersede/retire path or a documented manual correction), then restart the container; the boot loop applies `0204` and every later migration; (b) **hold**: leave `0204` pending and ship later releases only after noting that they are blocked behind it (E2) — so if later migrations are urgent, move `0204` out of the way is NOT allowed (renumbering applied history), instead resolve the data; (c) **restore** (last resort, loses writes since the pre-deploy backup, needs user approval): `bun scripts/co-newbiz/restore.ts <backup>` per `docs/runbooks/backup-restore.md` §3, then redeploy the prior image, as two separate sequenced actions (deployment.md §6).
4. After any fix, re-run the check, then the post-deploy verification.

**Stop condition**: the release is not "complete" until `pending` is empty or a recorded decision accepts the pending migration.

## Decisions needing user approval

| # | Decision | Recommendation |
|---|---|---|
| U1 | Approve running the production check (live, in container, or via the newest backup copy) before the release containing 0204 | Approve option 2 (backup copy) for the first run now; option 1 (live) immediately before cutover once the script is in the image |
| U2 | Treat existing cycles as flag-only, not a block on 0204 | Approve: a cycle is unrelated to the unique index; a block would delay the idempotency table protection for no gain |
| U3 | Add the optional `--require-prerelease-evidence` flag to `deploy-web.ts` (refuses deploy without a fresh `go` file) | Approve as opt-in, default off; it enforces the checklist without automating DB access |
| U4 | Stale threshold for `backup-copy` runs (72 hours default) | Approve 72 hours, and require "no link writes since the stamp" statement otherwise |
| U5 | Post-deploy re-run of the check in production after the release (approval at the same time as U1) | Approve; it is the only reliable proof that 0204 applied |

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Script not in the old production image, so live run is impossible before the first deploy | Certain on first use | Backup-copy path (D3 option 2); script ships with the release image afterwards |
| Backup-copy result under-counts recent writes | Medium | `source` and `source_age_hours` fields; conditional-go rule (D4) |
| Health 200 hides an aborted 0204 | Likelihood tied to duplicates (low today) | Mandatory post-deploy verification (D8); log grep as minimum |
| Cycle query per project cost grows | Low | Tens to hundreds of links per project; revisit if a project passes about 10,000 links |
| `schema_migrations` column names differ from assumption | Low | Confirmed at implementation against `db/migrate.ts`; fixtures use the real migrations |
| ADR-0210 live predicate (`superseded_by IS NULL`) later diverges from the script's edge query | Medium | One shared edge-loading helper, required in the ADR-0210 PR (D2) |
| Operator pastes identifying queries' output into a PR | Medium | Script never prints ids; runbook states aggregate-only for PR evidence |
| The 24-hour evidence file in U3 is stale-by-copy or forged | Low | Opt-in flag only; `checked_at` and `source` fields; human approval remains the control |

## Evidence

- **Read**: `docs/designs/2026-12-09-server-side-idempotency-design.md` (D6, rollback, production check result), `docs/designs/2026-12-09-link-write-path-protection-design.md` (D1), `docs/adr/0209-server-side-duplicate-protection.md` (follow-ups), `docs/runbooks/deployment.md` (§1, §3, §6, §8), `docs/runbooks/backup-restore.md` (tools, rollback), `docker/Dockerfile` (COPY lines), `docker/entrypoint.sh` (pre-deploy backup), `db/lib/value-chain-cycle.ts` (header and `findClosingPath`).
- **Not verified**: `schema_migrations` column names; whether `bun` is on the container PATH (the idempotency design flagged the same); `docs/designs/2026-12-09-prisma-schema-drift-design.md` did not exist when this was written, so D7 is an interface proposal to reconcile with data-architect; ops-cadence section numbering. No database, container or server was touched.
- **Design Gate**: spec registration (`scripts/spec-register.ts`) is run by PM at the Row 0 step, not by this design.
