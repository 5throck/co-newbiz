# Docker Build Context Hardening, Selective Docs Slimming, and Multi-Arch GHCR Cleanup

- Spec ID: `2026-12-01-docker-hardening-and-ghcr-cleanup`
- Date: 2026-12-01
- Status: **Implemented**
- Related: `T-20261201-028`, `T-20261201-027`, design `2026-09-23-docker-image-retention-deploy-restore`, ADR-0074

## Background

Following the T-20261201-027 repository privacy flip and GHCR package audit (T-20261201-028), three container-packaging hardening gaps remained:

1. `.dockerignore` denied only `db/data/**` and literal `db/dev.db`, leaving wildcard SQLite/WAL/SHM/backup variants and local `db/backups/**` or `db/archive/**` directories exposed to local `docker build` contexts.
2. `docker/Dockerfile` copied `docs/` wholesale into both the build and runtime stages (~62.2MB image layer), shipping non-runtime trees (`docs/reports/`, `docs/evidence/`, `docs/media/`, `docs/designs/`, `docs/runbooks/`) into the production container even though the application reads only three specific paths under `docs/`.
3. `.github/workflows/docker-cleanup.yml` relied on `actions/delete-package-versions@v5` with fixed `min-versions-to-keep: 10`, which counts raw multi-arch sub-manifests rather than tagged image indexes, caps at 100 deletions per run, and has no `workflow_dispatch` override.

## Requirements

- **REQ-1 (.dockerignore DB family coverage)**: After `!db/**`, deny `db/*.db*`, `db/*.sqlite*`, `db/**/*.db*`, `db/**/*.sqlite*`, `db/data/**`, `db/backups/**`, `db/archive/**`, and `db/dev.db`, while preserving legitimate `db/` sources (`db/client.ts`, `db/migrate.ts`, `db/migrations/`, `db/lib/`, `db/repositories/`) and `app/web-next/prisma/schema.prisma`.
- **REQ-2 (Selective `docs/` COPY)**: Replace wholesale `COPY docs ./docs` and `COPY --from=build /repo/docs ./docs` (and `!docs/**` in `.dockerignore`) with the exact build/runtime-needed subset:
  - `docs/adr` (`GET /api/admin/adr`)
  - `docs/governance/governance-registry.generated.json` (`POST /api/admin/governance/sync` static JSON import)
  - `docs/wiki/ko/images` (`GET /api/wiki/images/[file]`)
- **REQ-3 (Regression test pinning)**: Extend `tests/unit/dockerfile-next-config-imports.test.ts` to validate `.dockerignore` pattern evaluation and pin the selective `docs/` copy list while asserting wholesale `/repo/docs` is absent in both stages.
- **REQ-4 (Multi-arch-safe GHCR retention)**: Upgrade `.github/workflows/docker-cleanup.yml` with a `workflow_dispatch` `keep_tagged` input (default `"3"` = `latest` + 2 rollback `sha-*` tags), OCI child-manifest protection (fail-closed) for kept multi-arch indexes, paginated deletion without a 100-version cap, and post-prune live-tag reporting.

## Verification

- `bun test tests/unit/dockerfile-next-config-imports.test.ts` passes all pattern-coverage and selective-copy assertions.
- Local `docker build -f docker/Dockerfile -t co-newbiz-web:slim-test .` succeeds, docs layer drops from 62.2MB to ~7.5MB, and container boot + `/api/health` smoke check passes.
- `bun scripts/audit.ts` and real CI (including `docker.yml` PR build gate) pass before merge; post-merge `docker.yml` publish + `docker-cleanup.yml` dispatch (`keep_tagged=1`) prunes all pre-scrub `sha-*` tags.
