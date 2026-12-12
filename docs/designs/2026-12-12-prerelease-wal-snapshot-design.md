---
lang: en
date: 2026-12-12
status: implemented
owner: release-engineer, dba
spec: 2026-12-12-prerelease-wal-snapshot-design
related: docs/designs/2026-12-09-prerelease-db-checks-design.md
---

# Design: Safe WAL snapshot inspection

## Problem

A self-contained SQLite database retains WAL journal mode after its writer closes. On Bun 1.4.5, a read-only open of that database without WAL and shared-memory sidecars can fail with `SQLITE_CANTOPEN` on the first query. This was reproduced with a scratch database created and closed using SQLite; no production file was used. The pre-release checker currently copies a DB and any sidecars separately and opens the copy read-only. Sequential copying of a live DB and WAL can also represent different instants, so an apparently successful check must not certify a mixed snapshot.

## Requirements

1. The source DB and its existing sidecars must remain unmodified. The evidence must not claim a live database was checked when a backup was checked.
2. For a self-contained, consistent backup copy, initialize any needed SQLite WAL coordination only inside the private disposable snapshot directory. Run all check queries through a read-only connection to the disposable copy. Never checkpoint or change the source. Delete the temporary directory on success and failure.
3. Do not infer that a standalone file is consistent merely because sidecars are absent. Use the documented online backup procedure and its provenance for the release; a missing or inconsistent WAL must never yield a false `go`.
4. Do not copy an actively changing live DB and WAL independently as evidence. Preserve the existing `live` interface only if a consistent SQLite snapshot can be acquired without writing the source; otherwise fail closed with an actionable status and require a consistent backup copy. Never quietly relabel the source.
5. Preserve current evidence schema and its read-only meaning; explicitly distinguish a writable disposable preparation handle, if used, from the read-only query handle. Never make source writes to work around sidecars. A failure must not produce a `go`.
6. Test synthetic standalone WAL with no sidecars; backup with committed uncheckpointed WAL; missing WAL; concurrent writer during snapshot; malformed database; cleanup; source DB and sidecar integrity before/after; and both supported source modes. Verify actual query results, not only process exit. Include the user-requested migration-first rehearsal on disposable copies only.

## Decision and limits

The optional `--verified-standalone-backup` flag applies only to `--source backup-copy`. It is an operator attestation that the input was produced as a complete, self-contained, consistent online backup (for example, `VACUUM INTO`), and is not being written. The checker does not establish or verify that provenance. Missing WAL cannot be distinguished from a correctly checkpointed WAL-mode database by inspecting the main file; this flag must not be used on a raw database copy whose WAL might be missing. A nonempty adjacent WAL causes this path to fail closed.

Only a private temporary copy is opened with a writable coordination handle; it is held open while a separate read-only connection performs the checks. The source and its sidecars are never opened by SQLite on this path. The existing default path and `--source live` remain unchanged for compatibility, including their existing limitation: sequential copying is not an atomic live snapshot. Neither the new flag nor a successful check authenticates source identity, proves backup completeness, or replaces the operator's provenance and write-quiescence procedures. No claim of safe concurrent snapshot acquisition is made. User production data and the current operating service are outside this design's modification scope.

For the attested path the checker compares source device, inode, size, modification and change timestamps, and SHA-256 before and after copying, and verifies the copied bytes have the same SHA-256. Detected changes or replacement fail closed. These checks reduce the risk of a changing input; they do not prove the input's identity or establish that an absent WAL was safely checkpointed. The JSON evidence and deploy gate do **not** contain or validate the operator's attestation or backup provenance. Production deployment requires independent proof tying the fresh, self-contained online backup to the intended database; a `go` result alone cannot provide it. This limitation remains until a separate evidence-contract change is designed and reviewed.
