---
title: "Training practice isolation — per-learner deal copies, S5/S8 checkpoints and capture persona/locale support"
status: implemented
lang: en
date: 2026-12-20
last_updated: 2026-12-20
owner: platform-lead; backend-engineer; frontend-engineer
domain: technical/app
spec: 2026-12-20-training-practice-isolation-design
related: docs/designs/2026-12-19-training-demo-scenarios-design.md, docs/adr/0238-training-demo-scenarios-and-training-profile.md, app/web-next/lib/training/engine.ts, app/web-next/lib/training/catalog.ts, scripts/co-newbiz/seed-s1-s12-demo.ts, scripts/co-newbiz/manual-capture.ts, scripts/co-newbiz/capture-training.ts
---

# Training practice isolation — per-learner deal copies, S5/S8 checkpoints and capture persona/locale support

- **Status**: implemented (2026-12-20). Extends the approved 2026-12-19 training demo scenarios design without changing the training profile guard, ownership ledger schema, removal model, or showcase scenarios.
- **Problem (remaining gaps from the initial slice)**: practice runs shared one scenario-prefixed deal copy across all numbered learner accounts; `bf-practice-s8`, `gf-practice-s5` and `gf-practice-s8` were planned but absent from the catalog; and capture logs in as harness accounts with only entry-level locale metadata.
- **Decisions**:
  1. Practice runs seed one independent deal copy per learner (`{idPrefix}-l<nn>-...`, e.g. `trn-bf-p4-l01-opportunity`/`-project`) using the existing deterministic seed functions with the copy prefix. Each learner persona account (`trn-{scenario}-{persona}-{nn}`) is granted membership only on its own copy's project; disabled seed fixture accounts may be shared across copies. Showcase keeps one shared read-only deal with `learners` fixed to 1.
  2. Engine apply/verification loops all deal copies, verifies carrier rows and expected gates per copy, rejects cross-learner memberships, and lists verified copies in `deal_copies`. Removal uses the ownership ledger across all copies; re-apply/reset restores/reactivates only copies still in the new run and leaves dropped copies' retained immutable history inactive/tombstoned. `Allocation of memberships` lives in `ensurePlannedAccess` via the learner-number → copy-project map.
  3. Checkpoints are added by extending `SeedOptions.checkpoint` and gate-contract stop points: `bf-practice-s8` stops the brownfield ladder after `target_screening` (WACC, target selection and adoption left open; expected opportunity gates screening/pre_fs/target_screening GO, project gates empty); `gf-practice-s5` stops after deal shape with screening GO and no `greenfield_assessment`; `gf-practice-s8` seeds S8 data and stops the greenfield ladder after `pre_fs` (WACC/fs open). Scenarios are registered in `scenarios.json` with distinct prefixes `trn-bf-p8`, `trn-gf-p5`, `trn-gf-p8` and ko/en/ja titles/descriptions.
  4. `manual-capture.ts` with `capture-training.ts` seeds scenario captures through the training engine (training profile env scoped to the seed call), maps manifest actors to scenario persona accounts (`analyst`→`lead`, `admin`→training admin, `password-change`→`lead`; persona actors direct; repeatable `--actor <actor>=<persona>` override), logs in with one-time credentials and handles forced password change. Legacy mode retains harness analyst/admin and both showcase chains. Manifest locale metadata supports entry-level `locales` and top-level `locales.<locale>.captures` overrides plus localized `generated_for`; training capture manifests live under `training/captures/`.
  5. Docs (`docs/training/{ko,en,ja}`, runbooks) and generated projections are updated; `docs/context.md` and wiki files are untouched.
- **Verification**: unit tests `training-practice` (2- and 3-learner isolation, remove/re-apply/reset, all checkpoints), `capture-training` (actor mapping, manifest metadata, real manifest smoke), `training-admin-api` catalog list; `typecheck`, `typecheck:web`, `bun run audit`, projection `--check` gates.
- **Known limits**: cohorts remain dropped; topic/run-scoped `trn-<track>-r<seq>` prefixes are still not used for showcase (fixed `demo-*` IDs); GF S8 still carries later-stage seeded data from the monolithic seed (checkpoint gates/WACC are correctly open); localization of scenario narrative and ja runtime/wiki remain later phases.
