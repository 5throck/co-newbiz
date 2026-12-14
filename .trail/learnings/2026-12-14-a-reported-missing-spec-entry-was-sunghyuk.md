---
title: A reported missing spec entry was already registered by the landing PR
author: SungHyuk
date: 2026-12-14
branch: pr/20261214-specs-register-refresh
cost: { minutes: 12 }
id: l-99b29763
scope: repo
status: active
src: agent
touches:
  - docs/specs/entries/2026-12-13-deals-period-grouping-design.json
  - docs/specs/entries/2026-12-13-forward-demand-growth-weighted-mean-design.json
  - docs/specs/registry.json
  - memory/2026-12-14.md
---

## Decided
- A design doc that appears to have no `docs/specs/entries/<id>.json` and no registry row is checked against `origin/main` before anything is written: `git grep <id> origin/main -- docs/specs/`. Here the entry and the row had landed inside the same PR as the design (#1158, commit cedd377d), so the "register it" step was a no-op.
- The remaining work was review_notes that had gone stale behind later PRs: `2026-12-13-deals-period-grouping-design` still described the 2026-12-13 two-month default (#1141) and "no activity sort", both superseded by #1155 (activity sort) and #1157 (newest month only, on the user's 2026-12-14 request); `2026-12-13-forward-demand-growth-weighted-mean-design` still called the sensitivity route a non-goal after #1146 closed it.
- Registry rows are hand-spliced in canonical id order. Regenerating `docs/specs/registry.json` rewrites unrelated notes.

## Tried and ruled out
- Re-creating the entry from the PM brief's field list. The entry already carried every field the brief asked for, so a rewrite would have churned accurate text for no gain.

## Watch out
- The local checkout lags `origin/main` by many merges; a grep in it reports gaps that do not exist. Fetch and grep `origin/main` (or a worktree off it) before concluding anything about registry state.
- A worktree with only a symlinked root `node_modules` fails audit at design-lint rule 9 (`@tailwindcss/node`), because dev-sync provisions the nested `app/web-next` install only after the audit gate. `cd app/web-next && bun install` first.
