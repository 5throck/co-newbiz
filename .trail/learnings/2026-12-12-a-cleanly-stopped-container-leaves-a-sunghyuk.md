---
title: A cleanly stopped container leaves a WAL database that cannot be opened read-only
author: SungHyuk
date: 2026-12-12
branch: fix/prerelease-wal-quiescent
id: l-11038510
scope: repo
status: active
src: agent
touches:
  - scripts/co-newbiz/prerelease-db-check.ts
  - tests/unit/prerelease-db-check.test.ts
  - docs/runbooks/deployment.md
  - docker/entrypoint.sh
---

## Decided
A cleanly stopped container leaves a WAL-mode SQLite database with no `-shm` sidecar: the clean stop checkpoints the write-ahead log and removes the shared-memory file, so any read-only open of that database fails on its first query with `SQLITE_CANTOPEN` ("unable to open database file"). It hit the 2026-12-12 production deployment on both `--source live` and `--source backup-copy`, and the operator had to create sidecars by hand on a copy to get `go`.

`scripts/co-newbiz/prerelease-db-check.ts` 1.2.0 now initializes SQLite's coordination files on its own disposable copy in every source mode (a short writable open of the temp copy, closed before the read-only checks), not only under `--verified-standalone-backup`. It fingerprints the named source (device, inode, size, `mtimeNs`, `ctimeNs`, SHA-256 of the database and each existing sidecar) before and after the copy and fails closed with `source_changed_during_copy`; the source is never opened by SQLite, only hashed and copied.

## Tried and ruled out
- Requiring `--verified-standalone-backup` on every deploy: it refuses a nonempty source WAL and is an operator attestation about backup provenance, so it cannot cover the live path, and it needs the same copy-side preparation anyway.
- Disabling WAL (`journal_mode=DELETE`): it changes the running service's write path and would mean writing to the production database from a read-only checker.
- Creating the sidecars next to the production file: writes to the source.
- Running the checks on a writable handle: the report's read-only claim (`db_opened_readonly: true`) would be false.
- Rewriting the already-pushed PR history to replace the `/sync` commit-message artifact with a descriptive subject by bypassing the pre-commit hook: forbidden. `scripts/hooks/pre-commit.ts` refuses both `--no-verify` and hand-set `SYNC_ACTIVE`/`DEV_SYNC_CONTEXT`; `/sync` is the only commit path, and its artifact subject is the repo norm.

## Watch out
- Migration-first for a container release needs `docker compose run --rm --no-deps -w /repo web bun scripts/co-newbiz/newbiz.ts db:migrate`: the service workdir is `/repo/app/web-next`, so `-w /repo` is required for the migration CLI and `db/migrations`.
- The entrypoint backup taken when the NEW container starts (`docker/entrypoint.sh`) is POST-migration once migrations were applied in a one-off container first; it must never be used as the rollback artifact — the quiescent copy taken before the migration is.
- `deploy-web.ts` prunes superseded image generations on success (`pruneSupersededGenerations`), so a code rollback may require rebuilding the prior commit rather than retagging an existing image.
- Bun opens SQLite lazily: `SQLITE_CANTOPEN` surfaces on the first query, not at `new Database(path, { readonly: true })` — assert on a query when reproducing or testing the defect.
