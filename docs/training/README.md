---
title: "Training demo scenarios — documentation index"
lang: en
doc_type: training-index
updated: "2026-12-19"
review_status: draft
---

# Training demo scenarios — documentation index

> **Current implementation note (2026-12-19)** — The first vertical slice implements the dedicated training deployment profile guard (`CO_NEWBIZ_DEPLOYMENT_PROFILE=training`), `/admin/training`, the two **showcase** scenarios `bf-s1-s12` and `gf-s1-s12` (apply / remove / reset, ownership ledger, KPI exclusion, training accounts), and training-profile suppression (scheduler ticks/jobs return `training_profile_skipped`, outbound integrations fail closed with `training_blocked`, startup warns with configured integration env var names only). Four **practice checkpoint** scenarios (`bf-practice-s4`, `bf-practice-s11`, `gf-practice-s4`, `gf-practice-s11`) are implemented (catalog v1.0.0); `bf-practice-s8`, `gf-practice-s5`, `gf-practice-s8` remain planned. Practice runs create numbered per-learner accounts (`-01`..`-NN`, `learners` 1–8); per-learner deal copies remain a documented gap — one scenario-prefixed deal copy per practice run is shared by the numbered accounts. The application UI catalogs currently cover **Korean and English only** (no Japanese catalog; `ja` UI locale is not active). The Korean, English and Japanese training documents in this directory are complete target documents for the scenarios and manual; full Japanese runtime and wiki localization is a pending multilingual design PR (ADR-0236/ADR-0237). Scenario narrative is not yet seeded into `localized_content`. Manual isolation remains recommended defense in depth (see setup) because a few indirect low-level surfaces are not guarded.

## 1. Scenario catalog

| Scenario id | Track | Mode | Checkpoint | Current status | Track doc |
|---|---|---|---|---|---|
| `bf-s1-s12` | Brown Field | showcase | — | Implemented (v1.0.0; showcase only) | [ko](ko/scenarios/brownfield.md) · [en](en/scenarios/brownfield.md) · [ja](ja/scenarios/brownfield.md) |
| `gf-s1-s12` | Green Field | showcase | — | Implemented (v1.0.0; showcase only) | [ko](ko/scenarios/greenfield.md) · [en](en/scenarios/greenfield.md) · [ja](ja/scenarios/greenfield.md) |

**Implemented practice scenarios:** `bf-practice-s4`, `bf-practice-s11`, `gf-practice-s4`, `gf-practice-s11`. **Still planned:** `bf-practice-s8`, `gf-practice-s5`, `gf-practice-s8`. The admin console lists the two showcase scenarios and the four implemented practice checkpoints.

## 2. Prerequisites

- A dedicated training instance and SQLite database — never a shared, development or production database. `CO_NEWBIZ_DEPLOYMENT_PROFILE=training` in the process environment and a dedicated `CO_NEWBIZ_DB_PATH` (recommended `db/data/co-newbiz-training.sqlite`).
- A separate port (recommended `7750`; never `7748` or `7749`).
- `CO_NEWBIZ_BACKUP_DIR` set to a writable backup directory (defaults to `db/backups`).
- External integration settings blank and scheduled jobs disabled or not registered (recommended defense in depth) — the training profile also suppresses jobs/integrations automatically (`training_profile_skipped` / `training_blocked`), but a few indirect low-level surfaces remain unguarded.
- An admin account on the training instance (a fresh training database creates the initial `admin` account with a one-time password file beside the database on first boot).

## 3. Documentation map

| File | Purpose |
|---|---|
| [ko/README.md](ko/README.md) · [en/README.md](en/README.md) · [ja/README.md](ja/README.md) | Locale index: scenario catalog, prerequisites and links |
| [ko/setup.md](ko/setup.md) · [en/setup.md](en/setup.md) · [ja/setup.md](ja/setup.md) | Environment setup, isolation, `/admin/training` operations, credentials, backup/restore, troubleshooting, limitations |
| [ko/guidelines.md](ko/guidelines.md) · [en/guidelines.md](en/guidelines.md) · [ja/guidelines.md](ja/guidelines.md) | Instructor guidelines: objectives, persona mapping, agenda/timeboxes, exercises, assessment, reset, PII/security, accessibility |
| [ko/scenarios/brownfield.md](ko/scenarios/brownfield.md) · [en/scenarios/brownfield.md](en/scenarios/brownfield.md) · [ja/scenarios/brownfield.md](ja/scenarios/brownfield.md) | Brown Field track companion: `bf-s1-s12` seeded state, expected gates, exercises, manual/capture links, planned checkpoints |
| [ko/scenarios/greenfield.md](ko/scenarios/greenfield.md) · [en/scenarios/greenfield.md](en/scenarios/greenfield.md) · [ja/scenarios/greenfield.md](ja/scenarios/greenfield.md) | Green Field track companion: `gf-s1-s12` seeded state, expected gates, exercises, manual/capture links, planned checkpoints |

Operational setup is also documented as a paired runbook: [Training environment runbook](../runbooks/training-environment.md) (English) and `docs/runbooks/training-environment_ko.md` (Korean).

## 4. SSOT and ownership

- **Scenario implementation (`app/web-next/lib/training/catalog.ts` and the existing seeds)** is the current machine-readable definition of the two showcase scenarios (fixed entity IDs, expected gates, accounts).
- **The user manual target is the wiki** (`docs/wiki`, rendered at `/wiki`). Today the wiki is Korean-only and has no training-specific pages; this document set is not yet projected into `/wiki/training/<locale>/...`.
- **`setup.md`** is the SSOT for environment configuration, apply/remove/reset operations, account/credential lifecycle, isolation guards, backup/restore and troubleshooting.
- **`guidelines.md`** is the SSOT for instructor facilitation: objectives, agenda/timeboxes, persona mapping, assessment, reset between cohorts, common pitfalls, accessibility and PII/security rules.
- **`scenarios/brownfield.md` and `scenarios/greenfield.md`** are the instructor/operator companions for seeded entities, expected states, exercises and answers, and manual/capture references. They link to the wiki pages instead of restating screen-by-screen clicks.
- **`docs/manuals/*`** are the role-based admin/operations/business manuals (not the user manual) and are cross-linked only where relevant.

## 5. Current gaps and pending phases

- **Checkpoints implemented; per-learner deal copies not yet.** Showcase `learners` is fixed to 1; practice runs accept `learners` 1–8 with numbered per-learner accounts, but share one scenario-prefixed deal copy per practice run (no cohort support).
- **Localization.** Scenario narrative is not seeded into `localized_content` (`localized_rows: 0`); the UI catalog has Korean and English only (no `ja` catalog and no active `ja` UI locale). Japanese training documents are provided as target content; full Japanese runtime and wiki localization is pending the multilingual design PR.
- **Training-profile suppression.** Implemented: scheduler ticks/jobs return `training_profile_skipped` before side effects, outbound integration clients (LLM, OTel, web research/search/fetch, DART, public-data collectors, notification email/webhook) fail closed with `training_blocked`, and startup warns with configured integration env var names only. A few indirect low-level surfaces remain unguarded (direct job-handler calls, legacy `watch-run.ts`, low-level defaults), so manual isolation — dedicated database, explicitly blank external key environment variables, disabled/not-registered scheduler jobs — remains recommended defense in depth.
- **Seed provenance.** Seeded human-act rows are captured in the ownership ledger and excluded from gate-integrity KPIs, but the applying-admin audit attribution rewrite for seeded acts is pending (existing seed fixture actors such as `demo-seed` remain recorded), and the business API `seeded` flag / UI "Seeded" badge is not yet wired.
- **Wiki and docs projection.** Training wiki pages, the `/wiki/training/<locale>/...` projection and full wiki localization are not yet implemented; the files in this directory are repository documents today (the admin page points to `docs/training/` as text, not an in-app link).
- **Fixed-ID reseed.** The current seeds use fixed IDs (`demo-s1-s12-*`, `demo-gf-*`); re-apply/reset copies retained ledger rows from the previous removed run and restores the tombstoned project rather than creating fresh run-scoped IDs.
- **Capture pipeline.** The scenario-parameterized capture script and training capture manifests are not part of this slice; capture IDs in the track docs are the design's target identifiers.
- **Exception coverage.** Brown Field includes a secondary killed opportunity, a HOLD-before-GO on the main chain, a waiver and a cleared condition precedent; Green Field has no separate exception deals. The full exception-module catalog and practice checkpoints remain planned.

## 6. Related records

- Design: [Training demo scenarios design](../designs/2026-12-19-training-demo-scenarios-design.md)
- ADR: [ADR-0238 — Training demo scenarios and a training profile](../adr/0238-training-demo-scenarios-and-training-profile.md)
- Runbook: [Training environment](../runbooks/training-environment.md) · `docs/runbooks/training-environment_ko.md`
- Manuals: [Admin manual](../manuals/admin-manual.md) · [Operations manual](../manuals/operations-manual.md)
- Existing wiki entry point (Korean): [`docs/wiki/ko/Home.md`](../wiki/ko/Home.md)
