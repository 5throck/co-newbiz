# ADR-0041: FX rate application timing policy with run-level snapshot

**Status**: Accepted
**Date**: 2026-08-20
**Deciders**: financial-analyst

## Context

Overseas M&A valuations are materially sensitive to whether transaction-date, period-average, or period-end FX rates are used for a given line item, and this choice was previously unspecified (meeting G4).

## Decision

`fx_policy(scope, rate_type, source_series_id)` fixes the rate type by item category — period-average for P&L items, period-end for balance-sheet items, contract-date for transaction consideration. Every run snapshots the rate actually applied and its source series for later reproduction.

## Consequences

Closes a design gap identified by financial-analyst at the pre-review meeting (G4) — see design §9 and CHANGELOG history.

## Amendment (2026-12-09) — relationship to ADR-0181, and the landed surface

**Context.** This ADR was Accepted but unbuilt: `fx_policy` (migration 0011) had
zero consumers and no run snapshot existed. ADR-0181 (2026-10-17) then shipped a
differently shaped FX model: one person-set reference rate per currency on
`entry_market_fx` at the opportunity level, used at the S1 -> S8 translation
seam, with NO rate-type dimension (it superseded ADR-0180's `bc.fx_rate`). The
ticket T-20261209-004 requires the two to stop describing different worlds.

**Which ADR is authoritative for what.**

| Line-item category | Authoritative model | Rate type |
|---|---|---|
| Entry-market translation (S1 derived size -> S8 business case, revenue / market-size basis) | **ADR-0181** — the opportunity's `entry_market_fx` reference rate (person-set wins; USD alone carries the labelled 1,400 default) | Recorded as `transaction_date` — the person-set rate IS a dated spot rate, not a period average |
| P&L / revenue items inside a financial statement | **ADR-0041** — `fx_policy` scope `pl` | `period_average` |
| Balance-sheet items | **ADR-0041** — `fx_policy` scope `balance_sheet` | `period_end` |
| Transaction consideration | **ADR-0041** — `fx_policy` scope `consideration` | `transaction_date` (the ADR's contract-date type) |

ADR-0181 is authoritative for the S1 -> S8 seam because it is what shipped and
what the numbers already follow; this ADR's rate-type policy governs
item-category translation of financial-statement values, which is a different
question and does not re-price the entry-market figure. Neither ADR is
withdrawn or superseded by the other — the split above is the record of which
one owns which category.

**What landed (migration 0205, `db/lib/fx-rate-policy.ts`).**

- `fx_policy` gains a unique `scope` key and three seeded rows (`pl`,
  `balance_sheet`, `consideration`) so the assignment is a fact, not only a
  column; `resolveFxRateType()` reads the row or falls back to this ADR's
  category default.
- `fx_rate_snapshot` persists `{run, currency, rate_type, rate, source,
  source_ref}` — the rate actually applied. A later reference-rate change never
  rewrites an earlier run's row (runs are immutable, ADR-0005); the identical
  write is idempotent and a conflicting rate is refused.
- The S8 parameter session (`recordBusinessCaseParams`) snapshots the
  ADR-0181 reference rate it will apply, with its source, so an audit can show
  which rate produced which number.

**Honest limit.** No period-average or period-end rate *series* exists in the
system (only the single reference rate), so the ADR-0041 rate-type rows are
declarations plus a resolution surface for a future statement translator; they
do not by themselves produce three different rates from one source. The
snapshot records what was applied, not a series that was never collected.
