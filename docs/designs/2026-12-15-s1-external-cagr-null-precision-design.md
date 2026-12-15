---
title: "S1 external reference CAGR — NULL for 'not stated', implied CAGR flagged as computed, two-decimal precision, and a compact consensus block"
status: draft (implemented in working tree 2026-12-15; promote in the registry after merge)
spec: 2026-12-15-s1-external-cagr-null-precision
date: 2026-12-15
last_updated: 2026-12-15
related: docs/adr/0228-s1-external-cagr-null-and-precision.md, docs/designs/2026-09-18-s1-growth-gap-calibration-design.md, docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/designs/2026-12-15-s1-web-anchor-cagr-carry-design.md, db/migrations/0224_external_reference_cagr_nullable.sql, scripts/co-newbiz/backfill-external-cagr-null.ts, app/web-next/lib/market-calibration.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/components/stages/market/GrowthBannerViews.tsx, tests/unit/s1-external-cagr-null-precision.test.ts
---

# S1 external reference CAGR: NULL, implied flag, precision, compact consensus block

- **Scope**: schema (one table rebuild), pipeline/library, one API view extension, one UI block, one cleanup script. UI change: the existing S1 growth tab only (no new screen, no new route); Onyx tokens and `formatPct` are reused unchanged.
- **Design Gate**: schema/data change, so ADR-0228 is required (ADR trigger: DB schema + data semantics). This note is the design of record; the ADR states the decisions.

## 1. Problem (verified on a copy of the live DB, 2026-12-15)

The S1 growth tab, "growth-rate consistency, bottom-up vs top-down", showed `CAGR 0.00%` for a recorded reference whose source states 7.73% (Precedence Research, hydrogen market, 2026-2035, row `mer-jks1c6djmxohgz32`). A live copy showed 21 of 23 `web_research` rows with `external_cagr_pct = 0`.

| # | Defect | Where |
|---|---|---|
| a | A missing CAGR was stored as the `0` sentinel (`externalCagrFrac ? round(...) : 0`). Every reader then needed `> 0` checks, the UI printed `0.00%`, and a row with sizes but CAGR `0` was judged `reference_incoherent` (stated 0 vs implied 7.7, gap > 1.5 pp). | `market-sizing-pipeline.ts` step 5-B auto-save; `market_external_reference.external_cagr_pct REAL NOT NULL` (migration 0113) |
| b | Precision: the auto-save and the top-down consensus rounded to one decimal (`Math.round(x*1000)/10`, `Math.round(x*10)/10`), so 7.73 became 7.7 (rendered `7.70%`). | pipeline ~5799 / ~5835 / ~5888, `resolveTopDownConsensus` |
| c | The consensus caveat ("top-down consensus is the primary source's stated CAGR - single input from the same source; for internal consistency only") repeated the source name and CAGR basis that the reference chip directly below already showed, and the chip printed the bare URL as a second line. | `consistency.tolerance` + `topDownReferenceChip` |

## 2. Decisions

| # | Decision | Summary |
|---|---|---|
| D-1 | NULL means "not stated" | Migration 0224 rebuilds `market_external_reference` with `external_cagr_pct REAL` (nullable). The writer (`appendExternalReference`) stores NULL for a missing, zero or non-positive CAGR and never writes the `0` sentinel; the validator maps an omitted/zero CAGR to NULL and still requires at least one of CAGR or size (400 `size_or_cagr_required`). The pipeline auto-save passes NULL when the source stated no CAGR. |
| D-2 | Implied CAGR is derived at read time and flagged | `effectiveReferenceCagr(row)` returns `{cagrPct, basis}`: `stated` (positive stored value), `implied` (`(external_size_b / base_size_b)^(1/(target_year-base_year)) - 1`, 2 decimals, needs base year/size, target size and `target_year > base_year`), or `none`. `ExternalReferenceView` gains `effective_cagr_pct` and `cagr_basis`. The implied value is never written back as a stated CAGR. Pipeline consumers (calibration gap, sweep, exclusion proposal, top-down consensus) use the effective value, so a stated-NULL reference with sizes still drives calibration. The UI shows an implied value tagged "computed" (ko locale label for computed value) and no value as "not stated" (ko locale label for not stated) - never `0.00%`. |
| D-3 | Two-decimal precision | Stored CAGR, the top-down consensus and the calibration `externalCagrPct` use `roundCagrPct` (2 decimals, `Math.round(x*100)/100` on percent; `Math.round(frac*10000)/100` from a fraction). `formatPct` already renders `PCT_DECIMALS = 2`, so 7.73 displays as `7.73%`. The step-5 summary label uses `toFixed(2)`. |
| D-4 | Backfill is a dry-run-first script, not a migration | `scripts/co-newbiz/backfill-external-cagr-null.ts` sets `external_cagr_pct = NULL` where it is `0` and `captured_from <> 'user'` (history rows included, none deleted). It never writes an implied value, never touches `captured_from = 'user'` rows (asserted by a before/after snapshot of every user row), takes a backup (`backup.ts`, ADR-0014) and a rollback manifest of every prior value before `--apply`, writes one audit row `market_external_reference.cagr_backfill_null`, and is idempotent (a re-run finds no candidates: no backup, manifest or audit). `--rollback <manifest>` restores the recorded values where the row is still NULL and not a user row. |
| D-5 | Compact consensus block, backward-compatible | Line 1 is the reference chip: label linked to `source_url` (no bare URL line), origin, target year, CAGR with its basis, record date. Line 2 is a short caveat from a catalog key that carries only what the chip lacks. New versions persist `consistency.toleranceKind` (`same_source` / `unverified_extract` / `llm_prior` / `not_entered`) and a short `consistency.tolerance`; `consistency.topDownCagrBasis` (`stated`/`implied`) is persisted additively. Versions stored before this change carry no `toleranceKind`, so the UI renders their stored `tolerance` text unchanged. |

### D-5 rationale: persisted kind plus render-by-kind, instead of stripping text at render time

`market_sizing_version.payload` is an immutable snapshot (ADR-0005), so old versions keep their long Korean note forever. Stripping the duplicate at render time would need Korean pattern matching on free text inside a `.ts` file (a new Korean literal in a file outside the i18n baseline) and would break silently the next time a builder's wording changes. Persisting a stable `toleranceKind` lets the UI render the caveat from the ko/en catalog (so the English UI is actually English) and leaves every old payload exactly as stored. The persisted short Korean `tolerance` keeps non-UI readers (exports, MCP) meaningful without the duplicated source/CAGR text, which live in `consistency.source` and the reference row.

## 3. Behavior contract

- **Write**: `{external_cagr_pct: 0 | omitted}` + sizes -> NULL; `{7.725}` -> 7.73; no CAGR and no size -> 400. Pipeline auto-save: stated CAGR `0.0773` -> `7.73`; none -> NULL.
- **Read (GET external-reference)**: `external_cagr_pct` is the stored value (nullable). `effective_cagr_pct`/`cagr_basis` are `7.73/stated`, `7.72/implied` (594.97 vs 304.73 over 2026-2035 gives 7.72%, not the source's rounded 7.73 - the value is derived, hence the "computed" tag) or `null/none`. A NULL CAGR is no longer compared against the implied CAGR, so it no longer trips `reference_incoherent`; a legacy `0` row still does until it is backfilled.
- **Pipeline**: the reference candidate keeps its two-point implied path; calibration (gap, sweep, exclusion proposal, constraints) uses the effective CAGR; the `calibration-sweep` route answers 400 `cagr_required` when neither a CAGR nor sizes exist.
- **UI**: chip text `CAGR 7.73%`, `CAGR 7.72% (computed)`, or `CAGR not stated`. The calibration panel's reference line uses the same label. The edit form leaves the CAGR field empty for a NULL value. Older servers without the additive fields are handled (a positive stored value is stated; 0/null is not stated).

## 4. Migration and operations

- `db/migrations/0224_external_reference_cagr_nullable.sql`: `@notransaction`, `@reversible: true`, ROLLBACK-SQL block (rebuild with NOT NULL, `COALESCE(external_cagr_pct, 0)`), pre/post hooks per ADR-0014. It reproduces every column, the `captured_from` and `market_geography` CHECKs, both FKs (including the `superseded_by` self-FK) and `idx_market_external_reference_industry`. Verified on a copy of the live database: 30 rows before and after, `PRAGMA foreign_key_check` empty. **Deviation from the 0061/0094/0220 template:** the rebuild runs inside `BEGIN IMMEDIATE; … PRAGMA foreign_key_check; COMMIT;` between `PRAGMA foreign_keys = OFF` and `= ON`, because the S1 pipeline writes this table concurrently (the write lock is taken up front and a failure before COMMIT leaves the original table intact).
- Order after merge (runbook `docs/runbooks/backup-restore.md` §3.1): backup, `db:migrate`, verify (health 200, `foreign_key_check` empty, `notnull = 0`, row count), deploy the new code, `backfill-external-cagr-null.ts --dry-run`, review the counts, then `--apply`. `--apply` (and `--rollback … --apply`) requires explicit `--db-path` and `--backup-dir` (exit 2 otherwise; both resolved to absolute paths and printed); Docker needs `--backup-dir /backups`. Dry-run may keep the defaults. The backfill refuses to run before 0224.
- Dry-run on a copy of the live database (2026-12-15 snapshot, migration applied on the copy): 30 rows, 6 user rows (untouched), 21 candidates (11 active, 10 superseded), 2 with an implied CAGR available (`mer-jks1c6djmxohgz32` hydrogen 2026-2035, `mer-uhpp241tmxonp06b` 2026-2027), 19 with no CAGR basis (shown as not stated). The copy was applied, re-run (0 changed) and rolled back from the manifest (21 restored).
- Rollback: `--rollback <manifest>` for the data, the ROLLBACK-SQL block or the pre-migration backup (`restore.ts`) for the schema. Rolling the schema back maps NULL to the legacy 0 sentinel, which is lossy by nature - the backup restore is the official path.

## 5. Non-goals and known limits

- `consistency.topDownCagr` (matrix payload) stays a number with `0` meaning "not entered" (UI shows the "not entered" label). Changing that payload contract is out of scope; the NULL semantics apply to the reference table and its view.
- `calibration_escalation.external_cagr_pct` (read-only history, always a real number) stays NOT NULL.
- `market-sizing-pipeline.ts` does not gain Korean literals: the short caveats replace the longer sentences one-for-one; the i18n-lint baseline count for the file is unchanged or lower.
- No change to `COHERENCE_TOLERANCE_PP`, the period window, grounding rules or the primary-source selection.
- An implied CAGR can differ slightly from a source's rounded stated CAGR (7.72 vs 7.73); it is labelled computed and is only used where the reference has no stated CAGR.

## 6. Tests

`tests/unit/s1-external-cagr-null-precision.test.ts` (migration metadata + rebuild + rollback SQL; validator/append NULL and 2-decimal storage; `effectiveReferenceCagr`/`deriveReferenceView` stated|implied|none and the NULL-is-not-incoherent rule; backfill dry-run counts, apply, idempotency, user rows untouched, implied not written, manifest rollback; `ReferenceChip` stated/implied/none/no-URL in ko and en; `ConsensusCaveat` kinds and the legacy note; source pins), `tests/unit/external-reference-null-cagr-route.test.ts` (PUT/GET contract, 400 `size_or_cagr_required`, viewer 403, unknown industry 404), and updated expectations in `sizing-matrix-guard`, `market-sizing-web-grounding` and `s1-quota-rescue` (two-decimal consensus, short caveat + `toleranceKind`, NULL auto-save, a stated 7.73% persisted as 7.73).
