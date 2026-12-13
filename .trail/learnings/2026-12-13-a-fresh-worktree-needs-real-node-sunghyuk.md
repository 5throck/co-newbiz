---
title: "A fresh worktree needs real node_modules and a symlinked external/ or 40+ tests fail on setup, not on the change"
author: SungHyuk
date: 2026-12-13
branch: feat/target-scope-segment-validation
id: l-07d92952
scope: repo
status: active
src: agent
touches:
  - CHANGELOG.md
  - "app/web-next/app/api/opportunities/[id]/entry-market-derivation/route.ts"
  - "app/web-next/app/api/opportunities/[id]/target-scope/route.ts"
  - app/web-next/lib/sizing-payload.ts
  - docs/architecture/openapi.yaml
  - docs/designs/2026-12-12-s1-consistency-design.md
  - docs/specs/registry.json
  - memory/2026-12-14.md
  - tests/unit/sizing-segment-refs.test.ts
---

## Decided
- For a worktree landing on co-newbiz, provision three things: a REAL `node_modules` at the repo root and at `app/web-next` (a copy, or a real `bun install`), and symlinks for the gitignored `external/` and `.venv` from the main checkout.
- Read a large failure count as environment, not defect: with the symlinked node_modules and no `external/`, `bun test` reported 8908 pass / 40 fail — the humanize server, the python render and financial-statement suites. Symlinking `external/` + `.venv` took it to 9144 pass / 2 fail, and both remaining failures reproduce on main.

## Tried and ruled out
- Symlinking `node_modules` into the worktree (fast, no copy): `bun test` unit suites pass, but `next build` fails with "Could not find the Next.js package (next/package.json)" and every `tests/scenarios/*` file dies at `startApp` before its first assertion. Turbopack does not resolve through the symlinked package root. Copying the root and `app/web-next` trees fixed it and the whole scenario suite then passed (205).
- Blaming a test failure on the change without checking main: `tests/unit/sizing-propagation.test.ts` times out in one test on both the worktree and main (tavily 432 + ddg timeouts — network-dependent), and one `axe-sweep` scenario failed under the full parallel run but passed on re-run.

## Watch out
- `scripts/lib/worktree-prep.ts` (dev-sync step 3.94) provisions nested installs and the Python env but deliberately never mirrors `external/` — a vendored-dep suite will fail until you symlink it yourself.
- `git worktree add <tmp> -b <branch> origin/main` gives you an isolated worktree, but every edit path in your tool calls must point into it. Editing by a remembered absolute path silently changed the shared checkout instead — copy the changed files over, `git restore` them in the shared checkout, and verify `git status` there shows only what was already dirty.
