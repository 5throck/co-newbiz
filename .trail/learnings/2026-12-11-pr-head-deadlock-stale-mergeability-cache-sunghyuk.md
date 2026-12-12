---
title: "PR conflicts with main: conclude the merge with dev-sync --conclude-merge first; re-land only if it fails"
author: SungHyuk
date: 2026-12-11
branch: feat/region-degeneracy-detection
id: l-72104f69
scope: repo
status: active
src: agent
touches:
  - scripts/dev-sync.ts
  - scripts/hooks/pre-commit.ts
---

## Decided
When a pull request conflicts with `main`, the first move is the sanctioned merge conclusion, not a re-land: `git merge origin/main` on the PR branch, resolve every conflict (`git add <file>`), then `dev-sync --conclude-merge`. That flag is the ADR-0081 exit for an in-progress merge (`scripts/dev-sync.ts`, the option comment near line 1022 and the MERGE_HEAD gate near line 3534): it verifies that no unresolved conflict file remains and then lets the standard gate battery and `git commit` produce the two-parent merge commit. The pre-commit hook refuses a bare commit made outside dev-sync, including a merge-conclusion commit; that refusal is the reason the flag exists, not a reason to re-land.

Re-landing on a new branch (close the PR as superseded, `git checkout -b <v2> origin/main`, bring the content across at file level, sync) is the fallback, used only after `--conclude-merge` itself fails. Record its failure output in the PR before falling back.

This note replaces its earlier text, which called the re-land playbook the sanctioned fix. That was wrong: on 2026-12-11 and 2026-12-12 four pull requests (#1109, #1113, #1121, #1122) were closed and re-landed as #1111, #1114, #1123 and #1124 because no one looked for the flag. It was not tried. Upstream ticket U-20261212-001 was filed on that wrong premise (the hook's refusal message names only the `/sync` skill, not the flag).

## Tried and ruled out
- Re-landing as the first move: ruled out. Four pull requests were closed and reopened under new numbers for a reason that did not exist (DEC-20261212-05).
- Cherry-picking commits onto the new branch: ruled out for the fallback as well, because commits must flow through dev-sync. Bring content across at file level instead: `git checkout <old-branch> -- <paths>`.
- Retrying `gh pr merge` and `gh pr update-branch` on a stale mergeability flag: ruled out. The cache refreshes only on a head or base event, and `update-branch` refuses to create one (see Watch out).

## Watch out
- Check whether the conflict is real before anything else: run `git merge-tree --write-tree origin/main <head>` locally on the same SHAs. For #1113 GitHub reported a conflict while that command showed the merge as clean. A clean result means the flag is stale and the merge can be concluded locally; a conflicting result is a real conflict to resolve.
- The refusal text of `scripts/hooks/pre-commit.ts` says only "Please use the /sync skill". It does not mention `--conclude-merge`; do not read it as proof that no sanctioned conclusion exists.
- File-level checkout of a shared JSON baseline (for example `scripts/co-newbiz/i18n-lint.baseline.json`) can silently REGRESS concurrent fixes from `main`. Always diff the staged file against `origin/main` and reconcile key by key before landing.
- If the spec dangling-reference gate fires during the re-land (staged registry references an untracked entry), the gate's own documented repair is `--honor-staged <file>` (index blob authoritative; T-20261117-015). Pre-verify with `audit --spec-check` and `i18n-lint`.
