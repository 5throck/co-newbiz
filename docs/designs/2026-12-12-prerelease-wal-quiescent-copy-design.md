---
lang: en
date: 2026-12-12
status: implemented
owner: release-engineer, dba
spec: 2026-12-12-prerelease-wal-quiescent-copy-design
related: docs/designs/2026-12-09-prerelease-db-checks-design.md, docs/designs/2026-12-12-prerelease-wal-snapshot-design.md
---

# Design: pre-release check on a quiescent WAL copy

## Problem

A SQLite database stays in WAL journal mode after its writer closes. A container that stops cleanly checkpoints the write-ahead log and removes the `-shm` coordination file, so the file an operator copies is a WAL-mode database with no sidecars at all. On Bun 1.4.5 a read-only open of that copy fails on the first query with `SQLITE_CANTOPEN` ("unable to open database file"), because SQLite needs the shared-memory file to attach to a WAL-mode database.

`scripts/co-newbiz/prerelease-db-check.ts` copies the database and its sidecars into a private temporary directory and opens the copy read-only. The previous change (`2026-12-12-prerelease-wal-snapshot-design`, PR #1119) added the `--verified-standalone-backup` mode, which initializes SQLite's coordination files on the disposable copy with a writable open. The default `--source live` and `--source backup-copy` paths were left as they were, so the one shape a cleanly stopped container always produces failed on both.

**Production evidence, 2026-12-12.** The operator copied `backups/pre-deploy-20261212-103907.db` alone into a scratch directory and ran the checker: `{"error":"check_failed"}`, exit 2, on `--source live` and on `--source backup-copy`. Reproduced again for this change from that same file: identical output. The operator then initialized the sidecars on the copy by hand to obtain `go`. The same shape is documented in `memory/2026-12-12.md` ("Open Issues"). Opening the copy writable once, and then read-only, makes the same checks pass — so the defect is the missing preparation step, not the check logic or the database.

## Requirements

1. Every source mode (`live`, `backup-copy`, and `backup-copy --verified-standalone-backup`) must reach a verdict on a quiescent WAL database with no sidecars. A failed preparation must never be reported as a `go`.
2. The named source file, its sidecars and its bytes must never be modified. Device, inode, size, modification and change timestamps, and SHA-256 are compared before and after the copy.
3. `--verified-standalone-backup` keeps its stricter meaning: it still refuses a nonempty source WAL and still rejects a copy whose bytes or identity changed during the copy.
4. Every check query still runs through a read-only handle, and the report keeps its `db_opened_readonly: true` meaning. A writable handle may exist only for the disposable preparation step.
5. Exit codes keep their meaning: 0 go, 1 hold, 2 could not run, 64 bad arguments.

## Decision

`snapshot()` initializes SQLite's coordination files on the disposable copy in **every** mode: a writable open of the temporary copy, one cheap query to force the header and the coordination files, then an immediate close. The read-only handle that runs the checks is opened afterwards, exactly as before. The ordering matters: the writable handle is closed first so the checks cannot inherit a writable connection.

The source-fingerprint comparison that PR #1119 added for the attested path now guards every mode. In the non-attested path the checker fingerprints the database and each existing sidecar (device, inode, size, `mtimeNs`, `ctimeNs`, SHA-256) before copying and again after the sidecars are copied; any difference fails closed with the new `source_changed_during_copy` status (exit 2). This also closes a pre-existing gap: a live database written during the copy could previously be certified as `go` from a mixed snapshot.

`--verified-standalone-backup` is unchanged in behaviour: the nonempty-WAL refusal before and after the copy, `copyStableBackup`'s byte and identity comparison, and `backup_changed_during_copy` all remain exactly as delivered.

## Why the source-immutability guarantee still holds

- The writable handle is constructed from the temporary copy path only. The named source path is never passed to SQLite in any mode — it is read with `statSync` and a plain file hash, and copied with `copyFileSync`. Nothing in the preparation step can reach it.
- The comparison is stronger than before for the default paths: an in-place write, an append, a replacement with identical bytes (a new inode), a truncation, or a sidecar appearing or disappearing between the two fingerprints fails closed.
- The disposable directory is created with `mkdtempSync` and removed on success and on failure, so the coordination files the preparation creates are deleted with it.
- The report's read-only claim stays true: every query that produces a number in the report runs on a read-only handle.

## Alternatives rejected

- **Require operators to always pass `--verified-standalone-backup`.** Rejected. The flag is an operator attestation that the input is a complete, self-contained online backup, and it refuses a nonempty source WAL; extending it to the live path would either weaken that meaning or make the live mode unusable. It also would not remove the need for this fix — the attested mode needs the very same copy-side preparation, so the defect would simply be inherited by a flag that today only appears to work because it prepares its copy.
- **Stop using WAL (`PRAGMA journal_mode=DELETE`).** Rejected. It changes the live write path and concurrency characteristics of a running service, and applying it means writing to the production database — precisely what a read-only checker must not do. It would also need to be done on the source, not on a copy.
- **Initialize the sidecars on the named file.** Rejected on requirement 2: it writes to the production database.
- **Open the copy writable and run the checks on that handle.** Rejected on requirement 4: the evidence would come from a writable connection, and the report's read-only claim would become false.
- **Open the copy with SQLite's `immutable=1`.** Rejected. It makes SQLite ignore a `-wal` file that is present next to the copy, so an uncheckpointed or torn WAL would be silently discarded and a stale snapshot could be certified `go`.

## Limits

The checker still does not establish that the input is the intended database, that a backup is complete, or that the operator's write-quiescence procedure was followed. The non-attested live path remains a sequential copy rather than an atomic SQLite snapshot; it now fails closed when the source changes during the copy, but a consistent-but-older source is still indistinguishable from a fresh one. `--verified-standalone-backup` remains the only path where provenance is attested, and the attestation is not part of the JSON evidence.

## Verification

`tests/unit/prerelease-db-check.test.ts` covers the defect shape directly: a WAL-mode database copied as a bare file (no `-wal`, no `-shm`) reaches `go`/exit 0 under `--source live` and under `--source backup-copy` without the attestation flag; the source stays byte-identical with no sidecars created next to it; `snapshot()` reads the copied rows through a read-only handle and removes the temporary directory; `--verified-standalone-backup` still refuses a nonempty source WAL with `active_wal_not_standalone` and exit 2; and a source changed during the copy fails with `source_changed_during_copy`. The original failure was reproduced before the change on today's production backup copy and re-run after it, and the reproduction is recorded in the PR.
