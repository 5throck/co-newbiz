---
title: S8 automation toolkit for sensitivity, staffing, gates and staleness
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# S8 automation toolkit for sensitivity, staffing, gates and staleness

## Requirements

- Provide read-only automation for the recurring review work around S8: downside risk decomposition, NPV p05 break-even conditions, staffing-plan checks, gate readiness prechecks, WACC/tax consistency checks, cross-stage staleness reports, and execution-brief drafts.
- Keep every command reproducible: seeded simulations use the project seed and the requested iteration count; identical inputs and seed produce identical percentiles.
- Never write assumptions, decisions, adoptions or gate verdicts from these commands. Human reviewers retain gate, adoption and confirmation authority.
- Keep existing `s8-compare.ts` deterministic comparison output backward compatible while adding opt-in flags.
- Register every new script in `scripts/SCRIPTS.md` and cover the pure helpers with unit tests.

## Implementation

### S8 simulation automation

`app/web-next/lib/s8-automation.ts` exports:

- `compareS8GrowthScenarios` — deterministic NPV/IRR/discounted payback and tax rows for explicit growth overrides (moved from the CLI).
- `analyzeS8Sensitivity` — common-random-numbers p05 decomposition: base vs growth dispersion fixed (`sigmaOverride: 0`) vs FX volatility fixed (`entryMarketFxVolatility: 0`).
- `solveS8P05BreakEven` — bisection over the same seeded simulation for growth mean, growth dispersion, capture rate, S5 opex reduction and Y5 utilization thresholds where p05 reaches zero; unsupported levers report `not_applicable` and bounds report `not_reached_within_bound`.
- `reconcileS8ScenarioResults` — compares latest persisted scenario rows (p05/p50/p95, deterministic IRR/payback, deterministic NPV fragment) against a fresh recomputation from current inputs.

`scripts/co-newbiz/s8-compare.ts` v1.1.0 adds `--sensitivity`, `--breakeven`, `--reconcile`, `--target-growth` and `--iterations`.

### Staffing, gate, WACC/tax and staleness checks

- `staffing-plan.ts` adds `auditStaffingPlan` (missing salary/on-cost/source, unpriced headcount, headcount dips, duplicate labels, manual-labor overlap); `scripts/co-newbiz/s5-staffing-check.ts` runs it read-only for a project or opportunity.
- `gate-precheck.ts` summarizes the existing rolled-back `previewGateSnapshot` into blockers, required human acknowledgements, unassessed kill criteria, missing validators, open non-waivable items and WACC state; `scripts/co-newbiz/gate-precheck.ts` selects an active project member automatically when `--actor` is omitted.
- `wacc-tax-check.ts` audits WACC/hurdle confirmation, CAPM component re-derivation differences, Korean statutory tax bracket agreement with the S8 model bands and the WACC tax-shield rate; `scripts/co-newbiz/wacc-tax-check.ts` runs it read-only.
- `staleness-report.ts` and `scripts/co-newbiz/staleness-report.ts` report S2 entry-market chain hash/mirror consistency, S5 pin staleness and S8 scenario reconciliation.
- `execution-brief.ts` renders an explicitly-marked draft brief from a read-only project snapshot; `scripts/co-newbiz/execution-brief.ts` produces it from the database.

### Skills

`investment-feasibility-modeling`, `scenario-planning`, `monte-carlo-simulation`, `talent-pipeline-planning`, `wacc-input-session` and `stage-gate-governance` document the commands, reproducibility expectations and the human-decision boundary.

### Tests

`tests/unit/s8-automation.test.ts` covers growth comparison, sensitivity determinism, break-even thresholds, reconciliation and seeded reproducibility. `tests/unit/automation-toolkit.test.ts` covers staffing audit, execution-brief rendering, gate precheck summary, WACC/tax audit and staleness counting.
