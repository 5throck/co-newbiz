# Design: retire LOCAL-PATCH(U-20261129-007) and LOCAL-PATCH(U-20261129-008) — delivered upstream machinery adoption

- **Spec id**: 2026-11-30-upstream-u007-u008-patch-retirement
- **Date**: 2026-11-30
- **Tickets**: U-20261129-007 / U-20261129-008 resolution side (upstream fixes landed in 5throck/ai-workspace-standards PR #2271: audit v2.75.0 + snapshot-freshness v1.1.0, test-runner v1.26.0)
- **Status**: implemented (owner standing instruction: process the 2026-11-29 co-newbiz wave tickets, including patch retirement after the upstream fixes land; landed 2026-11-30)
- **Affected**: `scripts/audit.ts` v2.74.0+LOCAL-PATCH → delivered v2.75.0, `scripts/lib/snapshot-freshness.ts` v1.0.0 → delivered v1.1.0, `scripts/test-runner.ts` v1.24.0+LOCAL-PATCH → delivered v1.26.0, `test-suites.json` (+`fileBudgets`), CHANGELOG.md

## 1. Problem

Two marker-registered LOCAL-PATCHes (ADR-0097 transitional state) carried co-newbiz-specific behavior in delivered core scripts, wiped-or-refused by every upgrade wave:

1. **U-007 audit discriminator**: the delivered snapshot-freshness gate armed on bare `templates/` — this project's domain `templates/deliverables/` business content collided with the root marker, FAILing every dev-sync step 3.9 on the missing `memory/skill-graph-metrics`. The local patch swapped the discriminator to `templates/common`.
2. **U-008 axe-sweep budget**: the delivered runner carried no budget row for the project-authored `tests/scenarios/axe-sweep.test.ts` (pre-delivery fork row: suite 900s / test 60s, v1.10.0 evidence run 41258720879, measured 302.6s solo on darwin) — the T-20261129-017 wave's equal-version delivery dropped the row and CI killed the file at 300092ms (run 46260732555). The local patch restored the row verbatim into the delivered runner's `FILE_TIME_BUDGETS`.

## 2. Resolution

Both upstream fixes are now delivered machinery (root PR #2271, merged to ai-workspace-standards main):

- audit v2.75.0 + lib/snapshot-freshness v1.1.0: the gate discriminates on `templates/common` via the unit-pinned pure predicate `snapshotFreshnessGateApplies` — this project (no `templates/common`) self-skips the root-only gate. **LOCAL-PATCH(U-20261129-007) is superseded: the patched audit.ts/lib copies are replaced byte-identically by the delivered v2.75.0/v1.1.0 twins.**
- test-runner v1.26.0: the manifest gains the optional top-level `fileBudgets` map (basename-keyed `{suite?, test?}` ms; resolution CLI > fleet row > manifest > suite wall > default; reaches builtin suites via `include`). **LOCAL-PATCH(U-20261129-008) is superseded: the patched runner row is evicted and the budget declaration moves to THIS project's own `test-suites.json`:**

```json
"fileBudgets": {
  "axe-sweep.test.ts": { "suite": 900000, "test": 60000 }
}
```

Same values as the fork row (v1.10.0 evidence run 41258720879: 302.6s darwin solo; CI ~1.6-2x slower — 900s leaves >2x headroom, test slot 60s per the fork row).

## 3. Acceptance criteria

1. `grep -c "LOCAL-PATCH(upstream-request: U-20261129-00[78])" scripts/` → 0 markers; delivered copies byte-identical to the upstream L1 twins at v2.75.0 / v1.1.0 / v1.26.0.
2. Project audit passes via contained-run (the snapshot gate self-skips; no other gate regressed).
3. `bun run test:e2e` (builtin scenarios via `include`) passes via contained-run with axe-sweep.test.ts completing INSIDE the declared 900000ms budget — the TIMEOUT message never cites 300000.
4. `bun run test:visual` (the declared sequential visual suite, 900000 walls) passes via contained-run — parity with the pre-retirement patched behavior.
5. Landed through this project's dev-sync pipeline (spec-check clean against this registry entry).

## 4. Test plan

contained-run (root runner authority, env allowlist, pre/post tree-mutation assertion) for the audit leg; contained-run with per-suite timeouts for e2e and visual. axe-sweep's completion line must show a duration within 900000ms.
