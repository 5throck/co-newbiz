---
lang: en
---

# Source deployment notes (2026-12-26)

Records of this repository's own deployment, moved out of the exported runbooks (`docs/runbooks/deployment.md`, `docs/runbooks/backup-restore.md`). This file is not part of the variant template export. The runbooks stay authoritative for procedure.

## This deployment

- Production has run as a Docker container on the operator workstation since 2026-09-21.
- Image `ghcr.io/5throck/co-newbiz-web`, container `co-newbiz-web` (both set in `docker-compose.override.yml`).
- Development port history: 8787 until 2026-09-20, then 7749, then 7748 from 2026-10-11 so that 7749 belongs to the production container the Cloudflare tunnel targets. Port 8787 is taken by an unrelated local Docker service on that machine.
- `app/server/` (Hono) and the old `app/web/` (Vite SPA) were decommissioned in the web-stack migration (Phase 6, 2026-08-26); see `docs/designs/2026-08-25-web-stack-migration-nextjs-prisma_ko.md`.
- Both `.env.prod` and the root `.env` pin `CO_NEWBIZ_PUBLIC_ORIGIN`.

## Release note: migrations 0221-0223

Migrations `0221` (adds `market_sizing_analysis.extra_search_queries`), `0222` (adds `llm_call_log.detail_json` and its purpose index) and `0223` (creates `s1_source_domain` and seeds 101 source-domain rows) are additive and reversible. No extra deploy step is needed beyond running the migrations: after migrating, verify that the `s1_source_domain` table exists and, once migration `0223` has been applied, that it holds the expected 101 seed rows (`SELECT COUNT(*) FROM s1_source_domain;`). Source-domain edits made in the admin console (`/admin/source-domains`) take effect at runtime on the next search without a redeploy.

## Operator cutover steps (2026-10-11 port swap)

The Cloudflare tunnel (`cloudflared`, a docker container on the operator machine, configured outside this repository) targets host port 7749 for `https://newbiz.example.org`. Until the swap, 7749 was the dev server; afterwards it is the production container. Run in order:

```bash
# 1. stop the dev server that currently holds 7749 (Ctrl-C in its terminal, or)
lsof -ti tcp:7749 | xargs kill
# 2. start dev on the new dev port
cd app/web-next && bun run dev            # http://localhost:7748
# 3. start production (pull when a published image is available; use --build while CI publish is blocked)
docker compose pull web && docker compose up -d
bun scripts/deploy-web.ts                 # alternative: pull + up + health check in one step
curl -s http://127.0.0.1:7749/api/health  # expect {"status":"ok"}
curl -sI https://newbiz.example.org/ | head -1
```

No dev-server host is built in. Every host other than localhost that fronts the dev server (LAN IP, Tailscale address, or a Cloudflare hostname such as `dev-newbiz.example.org`) must be listed in `CO_NEWBIZ_ALLOWED_DEV_ORIGINS` in the root `.env` (comma- or space-separated bare hostnames or IPs, no scheme or port; no code change needed). Restart the dev server afterwards: `next.config` is evaluated at startup and the root `.env` is not watched. Otherwise the dev server returns 403 for `/_next/webpack-hmr` and dev chunks and the page cannot hydrate. Production builds ignore this variable.

Also set `CO_NEWBIZ_PUBLIC_ORIGIN=https://newbiz.example.org` in `.env.prod` (see the Production section of `.env.sample`) and update any local MCP client config to `CO_NEWBIZ_API_BASE_URL=http://localhost:7748` (or the public URL). The production container starts with a fresh volume unless `co-newbiz-data` already exists; on first boot read the admin password once from `docker exec co-newbiz-web cat /repo/db/data/bootstrap-admin-password.txt` (written with permissions 0600, never logged — delete the file after the first login).

Rollback: `docker compose down`, then start the dev server on 7749 again (`cd app/web-next && bun --bun next dev -p 7749`) so the tunnel serves it as before; revert the port swap commit to restore the scripts.

## Restore rehearsal record

**2026-08-20 — Wave 5.9, first real rehearsal** (`deployment-and-release`/`database-operations` skills' own discipline, executed for real rather than only described):

- **Recovery drill**: fresh migrated scratch DB seeded with 2 rows → backed up → live file deleted (simulated total data loss) → restored → verified row counts AND actual row content matched. **Pass.**
- **Rollback rehearsal**: scratch DB migrated through 0009 → backed up (pre-migration-0010 state) → migration 0010 (`idx_audit_log_created_at`, a real, useful index — see its own file) applied and confirmed present → restore run against the pre-0010 backup → confirmed the index was gone and `schema_migrations` back to 9 rows. **First attempt failed** (see below); **second attempt, after the fix, passed.**

### Defect Found During Rehearsal (and why the rehearsal discipline matters)

The first rollback rehearsal attempt reported "restore verified" but the migration's effect (the new index) was still present afterward — `restore.ts` had copied the backup's main `.sqlite` file over the live path, but left the live DB's own `-wal`/`-shm` sidecar files in place. SQLite replayed those leftover WAL frames (containing the post-backup migration-0010 write) on next open, silently re-applying exactly the write the restore was supposed to undo — the row-count verification even passed, because the check ran against the DB *after* the WAL replay had already re-added the data, not against the file that was actually copied.

Fixed by checkpoint-truncating the live connection's own WAL in place (`PRAGMA wal_checkpoint(TRUNCATE)`) before closing and copying the backup over it, rather than attempting to delete the sidecar files afterward (which also turned out to have its own Windows file-lock timing issue during testing). Re-rehearsed after the fix — passed. This is the concrete example `deployment-and-release`'s own skill file points to when it says a rollback plan that has never been executed is unverified, not proven: this defect would not have been caught by code review alone; it took an actual restore-and-check to surface.
