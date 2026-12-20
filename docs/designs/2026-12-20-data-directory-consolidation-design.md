---
title: Data directory consolidation
status: approved
date: 2026-12-20
owner: data-architect
---

# Data directory consolidation

## Decision requested

The owner authorized implementation on 2026-12-21. Live database cutover remains a separate decision.

Adopt `db/data/` as the common directory for database runtime data and version-controlled reference inputs. Move the tracked base-rate input to `db/data/base-rates/`. Treat the host and Docker databases as separate environments until the owner explicitly chooses an authoritative dataset. This proposal does not authorize a data merge, deletion, cutover, or deployment.

## Current state and evidence

- `db/client.ts` resolves the database from the repository marker unless `CO_NEWBIZ_DB_PATH` overrides it. It opens SQLite in WAL mode. Path resolution and migration discovery must remain compatible.
- `docker-compose.yml` mounts the named `co-newbiz-data` volume at `/repo/db/data`. This is not the host checkout's `db/data` directory. Earlier inspection found both host and container services opening separate SQLite files; their business authority and contents have not been established.
- `data/co-newbiz.db` was observed as a zero-byte file with no open handle. This is an observation, not proof that no external script references it.
- `data/base-rates/2026-10-28-initial-public.json` is tracked source material. `docs/reports/2026-10-28-initial-base-rates.md` documents an import command using that path. Moving it changes a versioned input contract.
- `db/data/` currently contains the main DB, sidecars, backups, caches, reports and test artifacts. Treat existing files as unclassified until inventoried.
- `db/data/dart-corpcode-cache.json` and `db/data/krx-stock-code-cache.json` are Git-tracked. The Docker named volume masks image content at `/repo/db/data`: verify how these files are seeded and resolved in both fresh and existing volumes before relocating or classifying them as disposable.

## Target layout

| Class | Target | Lifecycle |
| --- | --- | --- |
| Active SQLite and SQLite-managed WAL/SHM | `db/data/co-newbiz.sqlite` within each environment | Persistent, excluded from Git; each environment has one designated authority |
| DB backups | Separate protected backup location outside the active volume, with documented retention | Persistent, encrypted and restore-tested |
| Runtime caches and generated reports | Existing paths until consumers are inventoried; then separate runtime subdirectories | Rebuildable only after verified classification |
| Test databases | Per-run temporary directory outside the active DB directory | Isolated; clean up only after process exit |
| Versioned base-rate input | `db/data/base-rates/` | Git-tracked, read-only reference data; not a mutable volume seed |

Container path equivalence does not imply data identity. Keep the named volume until a separately approved cutover. Do not point host and container at the same SQLite file across filesystem boundaries without validating locking and WAL semantics for that platform. Explicit overrides remain supported for tests and operators.

## Reference data in Docker

The parent named volume masks image files under `/repo/db/data`. Build the tracked base-rate directory into a separate immutable image path, `/opt/co-newbiz/reference/base-rates`, and mount that image directory read-only at `/repo/db/data/base-rates` as a nested bind mount sourced from the image is not supported by Compose. Instead, use an image build-time copy to the separate path and have the importer resolve its container default to `/opt/co-newbiz/reference/base-rates`; the repository and host canonical path remains `db/data/base-rates`. An explicit input file argument always wins. Do not populate or overwrite the named volume with tracked reference files: existing volumes can contain stale data and fresh volumes have different initialization behavior. Build the image with the tracked JSON explicitly included despite ignore rules; fail the build or startup validation if it is absent. Inventory container consumers and provide the resolved path in operator documentation. Verify Dockerfile COPY behavior, file permissions and exact CLI invocation in both fresh and existing volumes before implementation is accepted.

## Inventory and decision gates

1. Inventory all readers, writers, scripts, mounts, schedules, ignore rules, backup jobs and documentation referencing either directory, including absolute paths and overrides. Record ownership, classification, retention and environment; do not print sensitive content.
2. DBA identifies host and container dataset identity, schema/migration versions, business role and divergence using consistent snapshots and non-sensitive aggregates. Compare but do not combine rows automatically.
3. Owner chooses authoritative dataset per environment and whether migration between environments is required. If both hold unique business records, prepare a separate reconciliation design with entity-specific conflict rules and audit requirements; copying a file is not a merge.
4. DBA verifies backup availability, permissions, disk capacity and a successful restore drill. Obtain approval for the concrete cutover plan before modifying live storage.
   The existing backup script's checkpoint is not a read-only operation; do not run it against a live source as a supposedly read-only probe. Choose and validate a WAL-safe consistent backup method with the DBA, and test restoring the resulting artifact.

## Implementation plan after approval

1. Move the tracked input with Git to `db/data/base-rates/`, updating ignore rules with a narrow tracked-reference exception. Update current scripts, documentation, examples and tests after a complete reference inventory. Publish a transition note mapping `data/base-rates/` to the new path. Historical reports remain historical but point readers to the transition note. Explicit legacy `--file` paths fail with a clear migration message when absent; do not silently select a different file or maintain two divergent copies.
2. Separate test artifacts and classify runtime caches without deleting existing files. Validate Git ignore behavior and deployment volume permissions. Do not modify template-managed core scripts directly.
3. If cutover is approved, stop all writers and background jobs for the target environment. Use SQLite's supported backup mechanism or an independently validated consistent snapshot that includes WAL state; never copy only an active main database file. Preserve the original database and volume.
4. Restore the snapshot to the selected destination, verify SQLite integrity and foreign-key checks, migration version, expected non-sensitive counts and application health. Verify backup and scheduled jobs against the final path. Restart one designated writer and monitor.
5. Retain the source and verified backup for an owner-approved period. Remove a legacy file only after dependency inventory, non-use verification and separate approval; zero length alone is not sufficient.

## Rollback

Stop writers. Capture a consistent post-cutover snapshot before switching back. If any post-cutover writes exist, do not resume the old database until the owner approves an explicit reconciliation or data-loss decision, including the recovery point and affected writes. Restore the tested pre-cutover backup or switch the documented mount/path back only under that decision; validate integrity and health. Do not delete the original volume as a rollback step.

## Acceptance criteria

- One documented DB authority per environment; active path, overrides, mounts and backup destination are observable without exposing secrets.
- Referenced base-rate input remains available and imports resolve correctly.
- The tracked input is present in a clean checkout and in the built image; explicit and default import paths work on the host and in containers with both fresh and existing volumes. Verify read-only reference permissions, matching file contents, ignore rules, historical-path diagnostics, and removal of active references to the old location.
- Tests prove path resolution from root and nested working directories, explicit overrides, test isolation and container volume behavior.
- Regression tests cover `db/client.ts` repository marker discovery and `CO_NEWBIZ_DB_PATH` overrides, including nested working directories. Test fresh and existing Docker volumes for tracked cache availability and document the effective resolution path.
- Restore drill, integrity/foreign-key checks, application smoke checks and scheduled backup verification pass before live cutover.
- No legacy source is removed without an inventory and explicit decision. No host/container data is silently merged.

## Open decisions

The owner must identify the production authority and decide whether host and container should remain separate or be reconciled. DBA must verify actual consumers, data divergence, retention requirements, maintenance window and recovery objectives. No live database migration has been executed.
