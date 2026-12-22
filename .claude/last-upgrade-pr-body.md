## Upgrade delivery

Auto-composed from `.claude/last-upgrade-delivery.json` at delivery time — this body describes exactly the merged content.

- Variant: co-newbiz
- Template: 0.35.1 → 0.35.1
- Delivered: 9 file(s) at 2026-12-21T23:34:23.700Z

### Delivery footprint

- scripts/ — 6 file(s)
- agents/ — 1 file(s)
- docs/ — 1 file(s)
- (root) — 1 file(s)

### Decisions

- INFO: 211 / WARN: 122 / ERROR: 3

**Unresolved ERROR dispositions** (CONFLICT/TOMBSTONED: delivery skipped, project copy preserved; BEHAVIOR_REGRESSION: delivered, new sibling-test failure):
- `.github/workflows/ci.yml` (MERGE) — delivery would lower the LOCAL-PATCH marker count 1 → 0 (1 marker(s) lost) — MARKER_LOSS: write SKIPPED, project copy preserved (re-run with --disposition adopt-template[=glob] only once the template carries the patch hunk); lost LOCAL-PATCH ids: U-20261211-001
- `scripts/lib/auth.ts` (SYNC_IF_NEWER: scripts/) — equal-version drift with no provenance (project-evolved since the last delivery) — CONFLICT disposition: restore SKIPPED, project copy preserved (a content change must bump the version template-side; re-run with --disposition adopt-template[=glob] to take the template copy)
- `scripts/lib/ssrf.ts` (SYNC_IF_NEWER: scripts/) — equal-version drift with no provenance (project-evolved since the last delivery) — CONFLICT disposition: restore SKIPPED, project copy preserved (a content change must bump the version template-side; re-run with --disposition adopt-template[=glob] to take the template copy)

_Full inventory: `.claude/last-upgrade-delivery.json` (dev-sync Step 3.9 auto-E5 diff attribution; ERROR dispositions block auto-E5 until resolved)._
