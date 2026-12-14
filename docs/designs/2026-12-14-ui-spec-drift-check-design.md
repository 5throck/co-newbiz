---
title: "UI spec drift check — a WARN-only comparison of the as-built screen inventory against the app"
status: implemented
date: 2026-12-14
owner: frontend-engineer (script + tests), pm (dispatch, gate posture)
domain: technical/design
lang: en
related: docs/architecture/ui-spec.md, scripts/co-newbiz/ui-spec-drift.ts, tests/unit/ui-spec-drift.test.ts, app/web-next/lib/navigation.ts, docs/architecture/db-schema.md, tests/unit/db-schema-doc-drift.test.ts
spec: 2026-12-14-ui-spec-drift-check-design
---

# UI spec drift check

## Problem

`docs/architecture/ui-spec.md` was reconciled to the 81 routes the app actually renders
(PR #1179, 2026-12-14). Nothing keeps it that way. Its only staleness marker is a sentence in
the header that a person edits, and the previous reconciliation happened after 489 commits of
silent drift. The DB side already closes this hole with a hard guard
(`tests/unit/db-schema-doc-drift.test.ts`, PR #1183); the UI had nothing.

The document itself proposes the fix in §14 ("a mechanical drift check — proposed, not built") and asks for a
warning, not a red build: a route inventory legitimately lags a fast-moving screen, and a gate
that fails when the doc is edited first would block a normal working order.

## Decision

Build `scripts/co-newbiz/ui-spec-drift.ts` — the variant's own script directory (`scripts/co-newbiz/`),
because this reads project documents and project app code; it is not a delivered core script.

**WARN-only.** The default run prints findings and exits 0. `--strict` exits 1 so CI can tighten
later. It is **not** wired into `scripts/audit.ts`, into `audit-variant.ts`, or into any CI job in
this change; enabling a blocking gate needs PM's word.

Three comparisons, all filesystem reads (no network, no database, no new dependency):

1. **Route inventory.** `app/web-next/app/**/page.tsx` → route paths (groups `(…)` dropped,
   dynamic segments kept) vs what the spec names and what it claims.
2. **Navigation SSOT.** `lib/navigation.ts` (`NAV_SECTIONS`, `ADMIN_NAV`) vs the spec's
   information-architecture section, with catalog keys resolved through `locales/ko.json` so a
   mismatch is reported by **name**.
3. **Admin console count.** Admin routes vs `ADMIN_NAV` vs §5's route table, by route.

## Rules and their false-positive controls

The interesting part is what counts, because a check that cries wolf is turned off within a week.
Every rule below exists because the real document contains the case.

- **Mentions document; only the inventory claims.** A route is *documented* when the spec names it
  anywhere — a superseded IA tree still tells a reader the route exists. A route is a *claim*
  (must have a `page.tsx`) only when the closing as-built inventory or §5's admin table names it,
  and never when the name sits in the inventory's "what this review did not fix" register (§13),
  which names defects, not screens. This mirrors the DB guard: a mention in prose describes
  nothing.
- **Dynamic routes cover concrete ones.** `/deals/[id]/[stage]` backs the spec's
  `/deals/[id]/s1 … s12`; a one-segment match in either direction counts, so `/process/[stage]`
  and `/projects/:id` notation also resolve.
- **Bare segments are the project sub-screens.** §6's "main sub-screens" line names the 26 project sub-routes by segment
  (`dd`, `wacc`, …) and by full path elsewhere; both count.
- **Abbreviated project paths resolve.** One redirect row writes `/ic-review` for
  `/projects/[id]/ic-review`; a single-segment path whose segment is also claimed under
  `/projects/[id]` is read as that sub-screen.
- **Redirect stubs are routes.** `/`, `/pipeline`, `/settings`, `/process/[stage]` and
  `/admin/business-targets` render no screen — they are `redirect()`-only pages detected from
  source and **named in the output**, not dropped and not reported missing.
- **Templates are not routes.** A token carrying `{…}`, `<…>`, `…` or a glued placeholder (`s{n}`)
  is a notation, not a path claim.
- **An unresolvable catalog key is a finding naming the key**, never a silent skip.

## Output

Human-readable sections (route inventory, navigation SSOT, admin console), findings grouped by
kind with one line each, then the summary line `N routes, M documented, K findings`. `--json`
emits the same report for a future caller.

Exit codes: `0` always in the default WARN mode; `1` under `--strict` when at least one finding
was reported.

## Wiring, deliberately deferred

When (and only when) PM enables it, the variant audit hook calls it as a subprocess next to its
existing gates — `Bun.spawnSync(["bun", "scripts/co-newbiz/ui-spec-drift.ts"])` in
`scripts/co-newbiz/audit-variant.ts`, logging output as an advisory line and **not** folding the
exit code into `failed`. Until then the check runs by hand:

    bun scripts/co-newbiz/ui-spec-drift.ts

## Verification

- Real tree: `81 routes, 81 documented, 0 findings`, exit 0; `--strict` also exit 0.
- The check bites both ways, proven with a temporary route file and a temporary spec row:
  an undocumented `app/web-next/app/drift-probe/page.tsx` and a `/drift-ghost` row in the
  inventory table produced exactly those two findings (`82 routes, 81 documented, 2 findings`,
  `--strict` exit 1). A temporary `NAV_SECTIONS` entry produced the named navigation finding.
  All three probes were reverted before the change landed.
- `tests/unit/ui-spec-drift.test.ts` pins every rule above plus the real-tree assertion.

## Non-goals

- Not a gate. No CI job, no audit.ts wiring, no blocking behaviour in this change.
- Not a dashboard or a spec-linter for prose: it compares route paths, nav labels and the admin
  section set, nothing else.
- It does not edit the document. Fixing drift stays a docs pass with a person's judgement.
