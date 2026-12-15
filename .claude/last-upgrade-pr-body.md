## Upgrade delivery

Auto-composed from `.claude/last-upgrade-delivery.json` at delivery time — this body describes exactly the merged content.

- Variant: co-newbiz
- Template: 0.34.0 → 0.34.0
- Delivered: 178 file(s) at 2026-12-15T04:59:40.472Z

### Delivery footprint

- .claude/ — 25 file(s)
- .codex/ — 25 file(s)
- skills/ — 25 file(s)
- .agents/ — 24 file(s)
- .gemini/ — 24 file(s)
- .hermes/ — 24 file(s)
- scripts/ — 24 file(s)
- (root) — 3 file(s)
- docs/ — 3 file(s)
- .github/ — 1 file(s)

### Decisions

- INFO: 233 / WARN: 122 / ERROR: 2

**Unresolved ERROR dispositions** (CONFLICT/TOMBSTONED: delivery skipped, project copy preserved; BEHAVIOR_REGRESSION: delivered, new sibling-test failure):
- `.github/workflows/ci.yml` (MERGE) — delivery would lower the LOCAL-PATCH marker count 1 → 0 (1 marker(s) lost) — MARKER_LOSS: write SKIPPED, project copy preserved (re-run with --disposition adopt-template[=glob] only once the template carries the patch hunk); lost LOCAL-PATCH ids: U-20261211-001
- `scripts/validate-doc-folder.ts` (SYNC_IF_NEWER: scripts/) — project-evolved since the last delivery AND template changed — CONFLICT disposition: delivery SKIPPED, project copy preserved

_Full inventory: `.claude/last-upgrade-delivery.json` (dev-sync Step 3.9 auto-E5 diff attribution; ERROR dispositions block auto-E5 until resolved)._
