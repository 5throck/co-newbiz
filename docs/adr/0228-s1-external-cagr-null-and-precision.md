---
lang: en
status: Accepted (2026-12-15; implemented in working tree 2026-12-15, pending merge)
date: 2026-12-15
---

# ADR-0228: S1 external reference CAGR — NULL for "not stated", implied CAGR flagged as computed, two-decimal precision, compact consensus block

- Status: Accepted (2026-12-15; implemented in working tree 2026-12-15, pending merge)
- Date: 2026-12-15
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (the S1 growth-tab defect report)
- Reviewers: data-architect (nullability rebuild, backfill semantics); backend-engineer (writer/validator/view, pipeline consumers); frontend-engineer (chip and caveat); dba (migration 0224 execution, backup, backfill run)
- Design of record: `docs/designs/2026-12-15-s1-external-cagr-null-precision-design.md` (spec `2026-12-15-s1-external-cagr-null-precision`)
- Related: ADR-0005 (immutable snapshots — old version payloads are never rewritten), ADR-0012 (audit append-only), ADR-0014 (migration discipline — `@reversible`, ROLLBACK-SQL, pre/post hooks, backup first), ADR-0061 (money/size units), ADR-0142 (S1 calibration loop), ADR-0217 (S1 single-source pinning), ADR-0221 (legacy incomplete reference retirement — the same "never backfill an estimate as a stated value" posture), ADR-0211 (`schema.prisma` regenerated with schema changes)
- ADR trigger: DB schema change (`market_external_reference.external_cagr_pct` NOT NULL dropped, table rebuild, migration 0224) and a data-semantics change with a data backfill script.

## Context

The S1 growth tab showed `CAGR 0.00%` for a recorded reference whose source states 7.73% (2026-2035). On a copy of the live database, 21 of 23 `web_research` rows carried `external_cagr_pct = 0`. Three defects compounded:

1. **`0` as a missing-value sentinel.** `external_cagr_pct` was `REAL NOT NULL` (migration 0113), so the pipeline auto-save wrote `0` whenever the source stated no CAGR. Every consumer had to special-case `> 0`, the UI printed `0.00%`, and a row that had base and target sizes was judged `reference_incoherent` because stated `0` disagreed with the implied CAGR by more than the 1.5 pp tolerance.
2. **One-decimal rounding.** The auto-save and the top-down consensus rounded percent values to one decimal, turning 7.73 into 7.7 (displayed `7.70%`), although the project display standard is two decimals (`PCT_DECIMALS`).
3. **A duplicated caveat.** The persisted consensus note repeated the source name and CAGR basis that the reference chip below already showed, and the chip printed the bare URL on a second line.

## Decision

1. **NULL means "not stated" (D-1).** Migration `0224_external_reference_cagr_nullable.sql` rebuilds `market_external_reference` with a nullable `external_cagr_pct` (SQLite cannot drop NOT NULL in place; the 0061/0094/0220 `@notransaction` rebuild pattern, every column/CHECK/FK/index reproduced). **Deviation from that template:** the rebuild runs inside an explicit `BEGIN IMMEDIATE; … PRAGMA foreign_key_check; COMMIT;` between `PRAGMA foreign_keys = OFF` and `= ON`, because the S1 pipeline writes this table concurrently and an unwrapped rebuild could drop the table under a concurrent writer; `BEGIN IMMEDIATE` takes the write lock up front, and a failure before `COMMIT` leaves the original table intact (DBA review). The writer stores NULL for a missing, zero or non-positive CAGR; the validator keeps the "at least one of CAGR or size" rule (400 `size_or_cagr_required`); the pipeline auto-save passes NULL when the source stated no CAGR.
2. **An implied CAGR is derived at read time and always flagged (D-2).** `effectiveReferenceCagr` yields `stated`, `implied` (from `base_size_b`→`external_size_b` over `base_year`→`target_year`, 2 decimals) or `none`; `ExternalReferenceView` carries `effective_cagr_pct` and `cagr_basis`. An implied value is **never written back** as a stated CAGR. Calibration consumers (gap, sweep, exclusion proposal, constraints) use the effective value; the `calibration-sweep` route answers 400 `cagr_required` when neither exists. The UI renders `7.72% (산출값)` / `(computed)` for implied and `미기재` / `not stated` for none — never `0.00%`.
3. **Two-decimal precision (D-3).** Stored CAGR, the top-down consensus and the calibration external CAGR use 2-decimal rounding; the step-5 summary label uses two decimals; `formatPct` is unchanged (already 2 decimals).
4. **Backfill by dry-run-first script (D-4).** `scripts/co-newbiz/backfill-external-cagr-null.ts` nulls `external_cagr_pct = 0` where `captured_from <> 'user'`. It is not a migration because it is a data correction that must be reviewable (dry-run counts) and reversible (manifest of prior values), and because the live database should be migrated first and corrected after a human reads the counts. It takes a backup before `--apply`, writes one audit row (`market_external_reference.cagr_backfill_null`), is idempotent, asserts that no `captured_from = 'user'` row changed, and supports `--rollback <manifest>`.
5. **Compact consensus block, old versions untouched (D-5).** New versions persist `consistency.toleranceKind` plus a short source-free `tolerance`; the UI renders the caveat from the ko/en catalog by kind, after the reference chip (label linked to the source URL). Versions stored earlier have no `toleranceKind`, so their stored note renders as written (ADR-0005: payloads are immutable; render-time text stripping was rejected because it needs Korean pattern matching on free text and breaks silently when wording changes).

## Alternatives considered

- **Keep `0` and teach the UI to hide it.** Rejected: `0` is a legal growth rate for a flat market, and the incoherence check would keep misfiring.
- **Backfill the implied CAGR into the stored column.** Rejected (same posture as ADR-0221): a derived number would be indistinguishable from the source's own statement and would hide the "computed" provenance. It is derived at read time instead.
- **Do the cleanup inside migration 0224.** Rejected: the schema change should be a pure, verifiable rebuild; the data change needs a dry-run review and a reversible manifest.
- **Strip the duplicate text from stored notes at render time.** Rejected (see decision 5).
- **Round at the display layer only.** Rejected: the stored value itself was 7.7, so the precision was already lost.

## Consequences

- A CAGR-less reference is first-class: it is not shown as 0.00%, is not judged incoherent against its own sizes, and still drives calibration through the flagged implied CAGR.
- Stored and displayed CAGR keep two decimals end to end. Versions analysed before this change keep their stored one-decimal numbers (immutable).
- `external_cagr_pct` consumers must treat it as `number | null`; `effective_cagr_pct`/`cagr_basis` are the intended read surface. `calibration_escalation.external_cagr_pct` (read-only history) and the matrix payload field `consistency.topDownCagr` (0 = not entered) are unchanged.
- The legacy `0` rows remain "incoherent" until the backfill runs; the order after merge is backup, migration 0224, backfill dry-run, review, `--apply`.
- Rollback: data via the manifest, schema via the ROLLBACK-SQL block (NULL→0, lossy) or the pre-migration backup (`restore.ts`, the official path).
- Accepted limitation (user decision 2026-12-15): the backfill predicate `external_cagr_pct = 0 AND captured_from <> 'user'` cannot distinguish a genuinely stated 0% CAGR from the legacy missing-value sentinel; all 21 affected rows are web_research, accepted.

## Test contract

`tests/unit/s1-external-cagr-null-precision.test.ts` and `tests/unit/external-reference-null-cagr-route.test.ts` (new), plus the updated `sizing-matrix-guard`, `market-sizing-web-grounding` and `s1-quota-rescue` suites.

## Acceptance record

- Approver: New Business Review Lead (PM) for this ADR record. The migration and the backfill were exercised on a copy of the live database only; neither has been run against `db/data/co-newbiz.sqlite`.
