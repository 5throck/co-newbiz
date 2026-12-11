---
title: "PR head deadlock: stale mergeability cache + hook block → re-land playbook"
author: SungHyuk
date: 2026-12-11
branch: feat/region-degeneracy-detection
id: l-72104f69
scope: repo
status: active
src: agent
touches:
  - scripts/hooks/pre-commit.ts
---

## Watch out
GitHub's mergeability cache can go stale and then DEADLOCK: `gh pr merge` refuses (CONFLICTING/DIRTY) and `gh pr update-branch` ALSO refuses ("Cannot update PR branch due to conflicts") on a merge that `git merge-tree --write-tree origin/main <head>` proves clean on identical SHAs. The cache only refreshes on a head/base event, which update-branch itself refuses to create — no remote path self-heals.

## Decided
Sanctioned fix is the RE-LAND PLAYBOOK (used #1109→#1111 and #1113→#1114): local commits anywhere require the dev-sync pipeline (pre-commit hook hard-blocks direct commits, INCLUDING merge-conclusion commits with MERGE_HEAD present — scripts/hooks/pre-commit.ts v1.16.0; upstream U-20261212-001). So: close the deadlocked PR as superseded, `git checkout -b <v2> origin/main`, bring content FILE-LEVEL via `git checkout <old-branch> -- <paths>` (never cherry-pick — commits must flow through dev-sync), reconcile any concurrent main-side edits in shared files (e.g. i18n baseline keys) to main's values, pre-verify audit --spec-check + i18n-lint, then SYNC_SCOPED_STAGING=1 dev-sync. If the spec dangling-reference gate fires (staged registry references untracked entry), the gate's own documented repair is `--honor-staged <file>` (index blob authoritative; T-20261117-015). Also: file-level checkout of a shared JSON baseline can silently REGRESS concurrent fixes from main — always diff the staged baseline vs origin/main and reconcile key-by-key before landing.
