---
lang: ko
lang_reason: source-material
---

# ADR-execution audit minimal fixes (T-20261209-003 / -004 / -005) — design

**Spec ID**: 2026-12-09-adr-audit-minimal-fixes-design
**Date**: 2026-12-09
**Status**: Implemented
**Related ADRs**: 0005 (run immutability), 0018 (growth anchoring), 0021 (policy-change pipeline), 0041 (FX rate-type + run snapshot), 0060 (kill-criteria executability), 0074 (this design gate), 0181 (entry-market FX), 0187 D2 (base rates)

## 1. Problem

The 2026-12-09 fleet ADR-execution audit found three co-newbiz ADRs whose
declared mechanism has no implementation surface:

| Ticket | ADR | Gap |
|---|---|---|
| T-20261209-003 | 0021 | `policy_change` / `policy_impact` tables (migration 0011) have no writer; the change -> impact -> retroactivity -> notification pipeline has no code path. |
| T-20261209-004 | 0041 | `fx_policy` has zero consumers and no per-run rate snapshot exists; ADR-0181 shipped a simpler single-rate model, so the ADR set describes two different worlds. |
| T-20261209-005 | 0018 | A growth projection above the reference class's p90 is not flagged; the base-rate warning is unimplemented. |

## 2. Decision

Implement the minimal, honest surface each ADR requires, and record the
relationship between ADR-0041 and ADR-0181 so the ADR set stops contradicting
the code. No ADR is silently rewritten; amendments/notes are appended.

### 2.1 Policy-change pipeline (ADR-0021)

- New `db/lib/policy-change.ts`: `recordPolicyChange()` inserts one
  `policy_change` + N `policy_impact` in a single transaction, inserts one
  `regulation_change` notification row in the same transaction (delivery is the
  existing notify.deliver expansion), and appends one
  `policy_change_recorded` audit entry.
- New `POST /api/admin/policy-changes`: analyst-or-higher (viewer refused).
  The ADR names compliance-officer as a decider, but accounts carry
  admin | analyst | viewer; analyst+ is the faithful mapping.
- Retroactivity stays human: the route never touches `project_policy_pin` and
  leaves `applied_at` NULL.
- Target-type vocabulary: procedure | rule | checklist | glossary | skill |
  project | doc | other (validated in the lib; the table has no CHECK).

### 2.2 FX rate-type policy + run snapshot (ADR-0041)

- Migration 0205: unique `fx_policy.scope` index + three seeded rows (`pl` ->
  period_average, `balance_sheet` -> period_end, `consideration` ->
  transaction_date); new `fx_rate_snapshot` table keyed by
  `(run_id, currency, rate_type)` with `rate`, `source`, `source_ref`,
  `captured_at`, `captured_by`.
- New `db/lib/fx-rate-policy.ts`: `resolveFxRateType()` (policy row, else the
  ADR-0041 category default), `recordFxRateSnapshot()` (idempotent on identical
  write, refuses a different rate for the same key — ADR-0005), read helpers.
- The S8 parameter session snapshots the ADR-0181 reference rate it applies,
  as `transaction_date` with its `person`/`default` source.
- ADR-0041 amendment records which model is authoritative per line-item
  category: ADR-0181 for entry-market translation, ADR-0041 for
  financial-statement item categories.

### 2.3 Growth base-rate warning (ADR-0018)

- New `db/lib/growth-base-rate.ts`: `assessGrowthAgainstBaseRates()` compares a
  growth value with the sourced p90 from `base_rate` (ADR-0187 D2).
- `recordAssumption()` gains optional `referenceClassKey`; when the key is a
  growth key and the class is supplied, an above-p90 write returns an advisory
  `base_rate_warning` and names it in the audit target
  (`:base_rate_warning(p90=…)`). The write is never blocked.
- `recordBusinessCaseParams()` threads the class into growth keys and returns
  `warnings[]`; the params route accepts `reference_class_key` and echoes
  `warnings` + `meta.warning_count`.
- The reference class is explicit, never inferred: there is no project ->
  reference-class binding, and inventing one would fabricate the basis. No
  class or no sourced row => `not_available`, never a defaulted p50. The
  greenfield-fs kill criterion's sign-off half stays inert per ADR-0060.

## 3. Non-goals / honest limits

- No retroactive re-pin automation (ADR-0021 keeps that human).
- No rate-series collection: only the single ADR-0181 reference rate exists, so
  ADR-0041's rate types are declarations + a resolution surface, not three
  collected series.
- No UI change beyond the additive `warnings[]` field on an existing response.
- The growth warning is advisory and does not arm a kill criterion.

## 4. Verification

- `tests/unit/policy-change-api.test.ts` — route + lib: 1 change + N impacts,
  notification row, audit row, 401/403/400 paths, no pin mutation.
- `tests/unit/fx-rate-policy.test.ts` — seeded policy, policy override, applied
  rate survives a later rate change, idempotent/conflicting writes, audit.
- `tests/unit/growth-base-rate-warning.test.ts` — p90-crossing warning with
  provenance, inside-band / no-row / no-class honesty, params-session surface.
- `bun run test`, `bun run typecheck`, `bun run audit`.

## 5. Migration notes

Migration 0205 is additive (`@reversible: true`; rollback drops the snapshot
table/index and the three seeded policy rows). It assumes `fx_policy` has no
duplicate `scope` rows — true today because the table had zero consumers; a
duplicate would abort the migration transaction and leave it pending for a
human data decision.
