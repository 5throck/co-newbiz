---
title: "Promote 12 experimental skills to active after the skill-existence bar review"
status: implemented
date: 2026-12-16
last_updated: 2026-12-16
owner: pm
domain: functional/governance
lang: en
related: skills/SKILLS.md, docs/lifecycle/skills/regulatory-screening.md, docs/VERSION_MANIFEST.md
---

# Promote experimental skills to active

## Problem

Sixteen co-newbiz skills carry `status: experimental` and `lifecycle.phase: draft` after the ADR-0185 placement realignment. Each was held at experimental until the skill-existence bar (distinct trigger, owner, non-trivial artifact) was demonstrated. Twelve now meet that bar and should be active so the registry, lifecycle records and frontmatter describe their real state; five are deliberately kept experimental and one has a separate decision.

## Decision

Promote the 12 skills listed below from `experimental` / `draft` to `active` / `production`, on the user's approval of the PM recommendation:

| Skill | Version |
|---|---|
| `regulatory-screening` | 1.1.1 → 1.1.2 |
| `value-chain-stage-financials` | 1.1.0 → 1.1.1 |
| `forward-industry-research` | 1.1.0 → 1.1.1 |
| `target-costing-analysis` | 1.1.0 → 1.1.1 |
| `market-data-pipeline` | 1.1.0 → 1.1.1 |
| `deal-execution-playbook` | 1.2.0 → 1.2.1 |
| `policy-and-procedure-governance` | 1.1.0 → 1.1.1 |
| `sample-driven-report-writing` | 1.1.0 → 1.1.1 |
| `legal-risk-register` | 1.1.0 → 1.1.1 |
| `value-chain-driver-identification` | 1.1.0 → 1.1.1 |
| `group-level-review` | 1.1.0 → 1.1.1 |
| `company-intelligence` | 1.1.0 → 1.1.1 |

Each promotion changes `status` to `active`, sets `lifecycle.phase` to `production`, adds `last_reviewed: 2026-12-16`, bumps the patch version (frontmatter metadata change per the skill version-bump rules), and removes the stale experimental-hold boundary bullet. The `skills/SKILLS.md` rows and `docs/lifecycle/skills/<name>.md` records record the promotion with the 2026-12-16 phase-history row (reason: skill-existence bar met; approver: PM).

Kept experimental:

- `waiver-management` and `assumption-audit` — deliberately experimental per ADR-0036 and owner decision D6' (2026-10-28).
- `ip-fto-review` and `partnership-health-scorecard` — deferred until real use.
- `explain-me` — a separate decision, unchanged here.

## Scope

Frontmatter, skill body boundary bullet, `skills/SKILLS.md`, lifecycle records, platform mirrors (`.claude/`, `.gemini/`, `.agents/`, `.codex/`, `.hermes/`), `docs/VERSION_MANIFEST.md`, `docs/skill-graph.json`/`.md`, and `CHANGELOG.md`. No runtime code, API, procedure or schema change.

## Verification

- `bun scripts/validate-skills.ts`
- `bun scripts/skill-lifecycle-audit.ts` (the 12 are active; the 5 remain experimental)
- `bun scripts/generate-skill-lifecycle-records.ts --project . --check`
- `bun scripts/verify-skill-graph.ts`
- `bun scripts/audit.ts` and `bun scripts/audit.ts --spec-check`
- skill status/lifecycle unit tests
