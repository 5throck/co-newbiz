---
lang: ko
lang_reason: source-material
date: 2026-12-12
status: implemented
approved: 2026-12-12 (user chat approval; DEC-20261212-11)
last_updated: 2026-12-13
owner: backend-engineer (design and API), data-architect (schema review), frontend-engineer (UI), hr-integration-agent (methodology), pm (dispatch)
related: docs/adr/0027-compensation-harmonization-upward-bias-default.md, docs/adr/0174-total-investment-and-s8-handoff.md, docs/adr/0163-migration-runner-stop-on-error.md, docs/adr/0211-prisma-schema-generated-projection.md, docs/adr/0184-ui-i18n-catalog-adoption.md, db/migrations/0143_bc_line_end_year_comp_cohort5.sql, app/web-next/lib/comp-harmonization.ts, app/web-next/app/api/projects/[id]/comp-parity/route.ts, skills/compensation-harmonization-analysis/SKILL.md
spec: 2026-12-12-comp-parity-cost-direction-design
---

# Design — Comp-parity harmonization cost direction: full-population delta with per-side headcounts

> **Status**: **Implemented** — the user approved this design (D1–D9) by chat on 2026-12-12. The
> approval is recorded in `docs/decisions/DEC-20261212-11.md`. The functional half landed as
> PR #1132; the documentation half of §10 (ADR-0213, its `docs/adr/README.md` row, the
> `compensation-harmonization-analysis` SKILL.md 1.1.0 change and the spec-registry
> `implemented` flip) landed in the docs-only follow-up PR described in §11. This document is at
> `docs/designs/2026-12-12-comp-parity-cost-direction-design.md` and its spec id is
> `2026-12-12-comp-parity-cost-direction-design`; it is registered in `docs/specs/` at
> `status: approved`.
>
> **Implementation slice in this PR**: the whole functional change — design registration,
> migration `0207`, the regenerated Prisma projection, `lib/comp-harmonization.ts` 2.0.0, the
> comp-parity route and its OpenAPI summaries, `lib/api.ts`, the page, both locale catalogs, and
> the tests of §9. The ADR-0213 record, its `docs/adr/README.md` row, the
> `compensation-harmonization-analysis` SKILL.md 1.1.0 change and the registry
> `implemented` flip follow in a second, docs-only PR (§11 records the delivery collapse).
> The repository working tree was busy while this design was drafted; every anchor below was
> read from the working tree on 2026-12-12. No database (dev or production) was opened. Line
> numbers are secondary — implementers locate code by shape.

## 1. Problem

`app/web-next/lib/comp-harmonization.ts:51-53` computes the harmonization cost as

```
annualCostDelta = max(0, max(target, acquirer) − acquirer) × headcount
```

With `acquirer_median > target_median` — the classic M&A harmonization case, where the
acquirer pays more and the acquiree's under-paid employees must be raised to parity — the
formula reports **0**, while the real incremental cost is
`(acquirer_median − target_median) × acquiree headcount`. The one scalar `headcount` cannot
even say whose employees it counts, so the formula's `× headcount` silently assumed the
acquirer's side (the term it multiplies).

This landed as PR #1074 under ticket T-20261209-002, and the landed test
(`tests/unit/comp-harmonization.test.ts:25-33`) pins the inverted direction: it asserts the
target-higher case produces the cost and the acquirer-higher case produces 0 — exactly
backwards relative to the ticket's own description ("the uplift to bring target employees to
the acquirer median") and to the ticket's own two-direction test spec.

ADR-0027's verification rule ("both a target-higher and an acquirer-higher input case each
raise the modeled labor cost") is **unsatisfiable** in the current single-headcount shape:
`delta = max(0, floor − acquirer) × headcount` is identically 0 for every acquirer-higher
input, so half of the input space can never pass the rule. No test could have caught the
defect from inside that shape; the shape itself is the defect.

## 2. Governance finding on T-20261209-002 (recorded here; corrected outside this repo)

The ticket `/Users/techcross/git/ai_workspace/tickets/governance/T-20261209-002.yaml`
contains two mutually contradictory specifications of the fix:

- Its **description** supports the acquiree-only reading: "the modeled integration cost
  should be the uplift to bring target employees to the acquirer median", with the test spec
  "target above acquirer -> 0 cost; target below acquirer -> positive cost".
- Its **Expected** clause states the acquirer-side formula
  `max(target_median, acquirer_median) - acquirer_median, clamped at zero, multiplied by
  headcount` — which produces the opposite signs for the same two cases.

The implementer followed the Expected clause; the result and evidence blocks of the ticket
record the inverted direction as success (evidence cites "84,000,000 (target-higher) / 0
(acquirer-higher)"). A reader of the ticket cannot tell which spec was intended, and the
close-out evidence confirms the contradiction rather than resolving it.

**Correction path (out of this repo's implementation scope)**: the ticket lives in the
ai-workspace root repository, not in co-newbiz. At implementation time the workspace PM
records the governance correction there — an annotation on T-20261209-002 naming the
contradiction and pointing at this design, plus a follow-up ticket for the real fix. This
design records the finding so the repo's ADR trail and the ticket trail stay reconcilable.

## 3. Approved target semantics (user-approved this session, restated as the contract)

1. **Full-population delta**, ADR-0027-consistent. Floor = `max(target_median,
   acquirer_median)`; nobody's pay may go down (근로기준법 §94, unfavorable-change-to-
   employment-rules restrictions):

   ```
   delta = (floor − acquirer_median) × acquirerHeadcount
         + (floor − target_median)  × targetHeadcount
   ```

   Both terms are individually ≥ 0 (floor ≥ each median), so no clamp is needed — the old
   clamp existed only to mask the wrong-side multiplication. Because
   `floor = max(t, a)`, exactly one of the two terms is non-zero and the formula reduces to
   `(floor − min) × headcount of the lower-paid side`.

2. **The acquiree-only reading** `max(acquirer − target, 0) × targetHeadcount` — the reading
   the original ticket description supported — is the special case `acquirerHeadcount = 0`.
   It is recorded here as the interpretation of the old intent (and used for the legacy
   backfill, §5.3), but the **implemented formula is the full-population one**.

3. **`gap_pct` stays a signed informational metric** (positive = acquirer pays more). It
   never feeds the cost line. Unchanged.

4. **`harmonizedAnnualLaborCost`** becomes
   `floor × (acquirerHeadcount + targetHeadcount)`.

5. **ADR-0027's verification rule becomes expressible**: in an acquirer-higher case the cost
   rises by `(acquirer − target) × targetHeadcount > 0`; in a target-higher case by
   `(target − acquirer) × acquirerHeadcount > 0`. Both directions raise the modeled cost
   whenever the medians differ and both populations are modeled — which the single-headcount
   shape could never do (§1).

**Period basis (D9 — hr-integration-agent ruling, relayed by PM 2026-12-12)**: stored
`target_median` / `acquirer_median` are **annual salary (연봉, KRW/yr)**. The code and the
test/seed fixtures (85M/78M) were always annual-scale; the page's KRW/month locale text was
the defect. Consequences folded into scope: the unit-bearing locale keys are corrected
(§8), the monthly-scale form placeholders become annual-scale (§8), the lib header comment
documents the annual basis (§6), and the skill's step 1 gains the annual-basis sentence as
a structured skill-change request (§10) — a monthly-sourced median understates
`annual_cost_delta` 12×.

## 4. Decisions (D1–D9)

| # | Decision | Recommendation |
|---|---|---|
| D1 | Schema: rebuild `comp_benchmark` with `acquirer_headcount` + `target_headcount` (per-side k-anonymity CHECK), dropping the single `headcount` column | Approve |
| D2 | Backfill: legacy `headcount` interpreted as the **target (acquiree) side**; `acquirer_headcount = 0`; `annual_cost_delta` recomputed in-migration; legacy rows flagged for re-entry (no separate flag column) | Approve |
| D3 | Formula placement: pure helpers stay in `lib/comp-harmonization.ts`, breaking-signature bump to `@version 2.0.0` | Approve |
| D4 | API: POST body swaps `headcount` for `acquirer_headcount` + `target_headcount` (both required, each ≥ 5); audit action unchanged; GET returns both counts | Approve |
| D5 | UI: entry form gains two headcount fields; parity table gains both headcounts and the annual cost column; legacy rows show a re-entry warning | Approve |
| D6 | Governance: **new ADR-0213 amending ADR-0027** (not an edit, not a supersession) | Approve |
| D7 | Rollout: migration → lib → route/UI → tests → docs, all merged before one deploy; single-release co-deployment required | Approve |
| D8 | Adjacent drift fixes ride in the same PR: annual-scale form placeholders and the stale ≥3 → ≥5 locale wording (route.ts:52 and migration 0143 already enforce ≥5) | Approve |
| D9 | Period basis — hr-integration-agent ruling: stored medians are annual salary (연봉, KRW/yr); the KRW/month locale text is the defect; unit-bearing keys corrected, lib header documents the basis, skill step 1 gains the annual-basis sentence | Approve (ruled 2026-12-12) |

## 5. Schema and migration (D1, D2)

### 5.1 Current state (verified)

`db/migrations/0143_bc_line_end_year_comp_cohort5.sql` (ADR-0174 slice 2, decider-confirmed
k-anonymity floor raised 3 → 5 on 2026-10-15) rebuilt the table with
`headcount INTEGER NOT NULL CHECK (headcount >= 5)`, copying rows verbatim behind a guarded
assertion that no row held a 3- or 4-person cohort. The floor is a **policy** requirement, not
an ADR rule: `policies/group/neb-policy.md` §2.6 requires "`comp_benchmark` requires a minimum
cohort of 5". ADR-0174 records only the earlier CHECK rebuild (3 → 5) that implemented it — it
says nothing about sides, because the table then had one headcount. Applying the same floor
per side is the faithful extension of the policy: each side's population is itself a reported
aggregate and must independently satisfy k ≥ 5; a side with 0 is "not modeled", not
"suppressed small cell".

### 5.2 New shape (migration `0207` — the next free number, verified free at implementation time; `0206_value_chain_link_supersede.sql` is the current highest)

SQLite cannot ALTER a CHECK, so the table rebuilds in place — the 0143 pattern exactly
(temp assertion, rebuild, copy, rename, recreate view and index). One migration, inside the
default transaction wrapper (ADR-0163 statement-by-statement runner):

```sql
CREATE TABLE comp_benchmark_new (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES md_project(id),
  job_family TEXT NOT NULL,
  grade TEXT NOT NULL,
  acquirer_headcount INTEGER NOT NULL
    CHECK (acquirer_headcount = 0 OR acquirer_headcount >= 5),
  target_headcount INTEGER NOT NULL
    CHECK (target_headcount = 0 OR target_headcount >= 5),
  target_median INTEGER NOT NULL,      -- integer minor units (KRW won), ADR-0002
  acquirer_median INTEGER NOT NULL,
  gap_pct REAL NOT NULL,
  annual_cost_delta INTEGER NOT NULL,
  evidence_ref TEXT,
  CHECK (acquirer_headcount + target_headcount >= 5)
);
```

- The `= 0` branch exists **solely for legacy backfilled rows** (§5.3). New rows via the API
  carry both sides ≥ 5 (route-level, D4) — the schema admits the acquiree-only special case
  without letting a sub-5 side through.
- The combined-cohort CHECK is implied by either side ≥ 5; it exists to reject an all-zero
  row, which would be a cost line claiming no population.
- `v_comp_anonymized` is dropped and recreated exposing both headcounts; it still exposes no
  median columns (FR-SEC-05 aggregate-first, security-model §7 item 5).
- `idx_comp_benchmark_project` recreated unchanged. No table references `comp_benchmark`
  (0143 verified the same), so no FK toggle is needed.
- Backfill (in the same migration, deterministic SQL):

  ```sql
  INSERT INTO comp_benchmark_new
  SELECT id, project_id, job_family, grade,
         0,                                  -- acquirer_headcount: legacy = acquiree-only reading
         headcount,                          -- target_headcount
         target_median, acquirer_median, gap_pct,
         CAST(ROUND((MAX(target_median, acquirer_median) - target_median) * headcount) AS INTEGER),
         evidence_ref
  FROM comp_benchmark;
  ```

  The recomputed delta matches the lib formula for the `acquirerHeadcount = 0` special case;
  a unit test pins the SQL output against the lib output on the same fixture.

- **Re-entry flag**: derivable, no extra column — a row with `acquirer_headcount = 0` **or**
  `target_headcount = 0` is the single-side special case: no API path writes 0 (the route
  enforces ≥ 5 per side), and migration 0207 backfills legacy rows as `acquirer_headcount = 0`,
  so in practice such a row is a legacy row. UI and GET consumers treat it as
  "legacy single-side interpretation — re-entry required".
- `@reversible: conditional` with a `ROLLBACK-SQL` block per the 0206 convention: the
  rollback re-creates the single-`headcount` table and is valid **only while no new-format
  row exists** (named guard on any row with `acquirer_headcount = 0 AND target_headcount
  = 0`... the guard is: no row may have a non-NULL `evidence_ref` delta? No — the honest
  guard is `SELECT COUNT(*) FROM comp_benchmark` before/after: rollback is possible only
  while the table holds exactly the backfilled legacy rows, i.e. no POST-0207 row has been
  written. Guard: a temp CHECK table asserting `NOT EXISTS (SELECT 1 FROM comp_benchmark
  WHERE acquirer_headcount >= 5)` — a row with both sides modeled proves post-migration
  writes and closes the rollback window). After the window closes, rollback is a pre-deploy
  backup restore (ADR-0014, `scripts/co-newbiz/restore.ts`).
- Pre-hook (read-only): record `SELECT COUNT(*) FROM comp_benchmark` so the release engineer
  knows how many rows get reinterpreted. Post-hook: `GET /api/health` 200; the rebuilt table
  carries both CHECKs.
- **Prisma projection**: `app/web-next/prisma/schema.prisma` is regenerated in the same PR
  (ADR-0211 — migration PRs regenerate in the same PR).

### 5.3 Backfill decision rationale (D2)

| Option | Verdict |
|---|---|
| **Chosen — interpret legacy `headcount` as target side, `acquirer_headcount = 0`, recompute, flag for re-entry** | It is the documented old intent (the acquiree-only special case the original ticket description supported), so each legacy row becomes one coherent, explainable model instead of an invented combined-population assumption. The cost column moves in both directions and both moves are stated, not hidden: an **acquirer-higher** legacy row **gains** the cost it never showed — the old formula stored `0`, the backfill now stores `(acquirer − target) × headcount` (8 heads at 78M vs 70M → 64M) — and a **target-higher** legacy row **loses** the cost it stored — `(target − acquirer) × headcount` becomes `0` (12 heads at 85M vs 78M: 84M → 0), because the backfill reads the old headcount as the acquiree side and the acquiree already sits at the floor. Both classes are flagged for re-entry (§12 R2). |
| Interpret as acquirer side | Reproduces the stored deltas verbatim but keeps the defect's signature on every legacy row (acquirer-higher rows report 0) with nothing in the data saying so. Rejected. |
| Require re-entry, no interpretation | Equivalent honesty with worse ergonomics: rows would carry no computable delta at all until a person re-enters, and any downstream reader of `annual_cost_delta` breaks harder. The chosen option gives a stated interpretation plus the flag. |

**UI/API consequence**: legacy rows render with the re-entry warning (§7); the API GET marks
them; a legacy row whose recomputed cost is `0` shows an em dash rather than a number, so a
zero is never mistaken for a computed result (§8); analysts re-enter by recording a fresh row
(append-only — the old row is not updated, consistent with the audit/append-only discipline of
every write path here).

### 5.4 Production data state

UNKNOWN — no database was opened for this design. The migration is safe either way: zero
rows makes the backfill a no-op; any row count backfills deterministically. The pre-hook
count is the deploy-time check. If the count is large, the user may choose a re-entry
campaign before promoting the release; the design does not gate on it.

## 6. Formula placement and lib surface (D3)

Pure helpers stay in `app/web-next/lib/comp-harmonization.ts`; header `@version` bumps
1.0.0 → **2.0.0** (breaking signature change). Exported surface after the change:

| Export | Signature | Notes |
|---|---|---|
| `harmonizationFloor` | `(targetMedian: number, acquirerMedian: number): number` | Unchanged — ADR-0027 floor |
| `harmonizationAnnualCostDelta` | `(targetMedian: number, acquirerMedian: number, acquirerHeadcount: number, targetHeadcount: number): number` | Full-population formula (§3.1); both terms non-negative by construction, result rounded |
| `harmonizationUpliftBySide` | `(targetMedian, acquirerMedian, acquirerHeadcount, targetHeadcount): { acquirerUplift: number; targetUplift: number }` | New — per-side breakdown for UI transparency (exactly one side is non-zero) |
| `harmonizedAnnualLaborCost` | `(targetMedian, acquirerMedian, acquirerHeadcount, targetHeadcount): number` | `floor × (acquirerHeadcount + targetHeadcount)`, rounded |
| `compMedianGapPct` | `(targetMedian: number, acquirerMedian: number): number` | Unchanged — signed metric, never feeds cost |

Header comment rewritten: the two-questions distinction stays; the formula block becomes the
full-population form; the acquiree-only reading is named as the `acquirerHeadcount = 0`
special case; the single-headcount shape's inability to satisfy ADR-0027's verification rule
is recorded as the reason for the break. Per D9 the header also states the period basis:
median inputs are annual salary (연봉, KRW/yr), so `annual_cost_delta` and
`harmonizedAnnualLaborCost` are annual figures by construction of their inputs.

Identity the tests pin: `delta = harmonizedAnnualLaborCost − (acquirer × acquirerHeadcount
+ target × targetHeadcount)` (harmonized cost minus both sides' current run-rates).

## 7. API contract (D4)

`app/web-next/app/api/projects/[id]/comp-parity/route.ts`:

- **POST body**: `{ job_family, grade, acquirer_headcount, target_headcount, target_median,
  acquirer_median }`. Both headcounts required integers, each ≥ 5 — per-side k-anonymity at
  the entry boundary (schema admits 0 for legacy only; the route is stricter). Validation
  messages name the offending side.
- A request still carrying the legacy `headcount` field gets `400 invalid_request` with a
  message naming the replacement fields — no silent alias, so old clients fail loudly
  instead of double-counting.
- **Audit action unchanged**: `comp_benchmark.recorded`, same target format. ADR-0012
  unaffected.
- **GET**: rows return `acquirer_headcount` and `target_headcount` instead of `headcount`,
  plus the derived `legacy_row` flag (either side `0`), so a single-side row is never read as a
  normal entry; everything else (envelope, meta counts, ordering) unchanged.
- `docs/architecture/openapi.yaml`: `recordCompBenchmark` summary names both headcounts and
  the per-side k-anonymity; `getProjectCompParity` summary unchanged. No new operations.
- `app/web-next/lib/api.ts`: `CompBenchmarkRow` gains `acquirer_headcount: number`,
  `target_headcount: number`; loses `headcount`.
- **MCP**: verified by grep that no tool in `mcp/co-newbiz/` reads or writes
  `comp_benchmark` or comp-parity — nothing to change, and no MCP-scope expansion occurs
  (no ADR trigger beyond D6's).
- Reader sweep: `app/web-next/app/api/projects/[id]/dd/route.ts:46` counts rows only
  (`parity_rows`) — unaffected. `v_comp_anonymized` consumers read gap/cost columns —
  unaffected by the headcount split; the view's column set change is covered by the security
  test (§9).

## 8. UI and locales (D5)

`app/web-next/app/projects/[id]/comp-parity/page.tsx`:

- **Entry form**: the single headcount field becomes two (`acquirer_headcount`,
  `target_headcount`), `inputMode="numeric"`, each labelled with the ≥ 5 floor; the grid
  widens `md:grid-cols-5` → `md:grid-cols-6`. Per D8 the median placeholders at
  `page.tsx:178-179` become annual-scale — `"4800000"`/`"5200000"` (monthly-scale) →
  `"85000000"`/`"78000000"`, the annual figures the tests and seeds already use (D9).
- **Parity table**: gains columns for acquirer headcount, target headcount, and annual cost
  delta (tabular numbers, same `col-num` pattern). Showing the cost line makes the direction
  visible — the defect was invisible partly because the page never displayed the value it
  computed. The gap column keeps its signed chip (existing behaviour).
- **Legacy rows** (`acquirer_headcount === 0` or `target_headcount === 0`): the job-family cell
  carries a text status chip ("legacy — re-entry required", never colour alone) and the row's
  cost shows with a caveat; a cell whose population is not modeled shows an em dash, not `0`,
  and a legacy row whose recomputed cost is `0` shows an em dash too — the `0` a target-higher
  legacy row recomputes to is the *absence* of a modelled cost, not a computed answer; the
  section caption note explains the single-side interpretation and asks for re-entry.
- Accessibility (WCAG 2.1 AA): new table headers are real `th` cells; the legacy chip is
  text (no colour-only state); number inputs keep visible labels; axe sweep on `/comp-parity`
  re-run (tests/scenarios/axe-sweep.test.ts covers the route).

**Locale keys** (`pages.projects.compParity`, `locales/ko.json` is master per ADR-0184,
`en.json` must carry the same keys — catalog parity tests are merge gates):

| Key | Action | en / ko wording |
|---|---|---|
| `lblAcquirerHeadcount` | add | "Acquirer headcount (≥5)" / "인수사 인원 (5인 이상)" |
| `lblTargetHeadcount` | add | "Target headcount (≥5)" / "피인수사 인원 (5인 이상)" |
| `thAcquirerHeadcount` | add | "Acquirer heads" / "인수사 인원" |
| `thTargetHeadcount` | add | "Target heads" / "피인수사 인원" |
| `thAnnualCostDelta` | add | "Annual harmonization cost" / "연간 조화 비용" |
| `legacyRowNote` | add | "Legacy row — recorded with a single ambiguous headcount (acquiree-only interpretation). Re-enter with both sides." / "기존 행 — 단일 인원수로 기록됨(피인수사 한쪽 해석). 양쪽 인원을 다시 입력하세요." |
| `chipLegacy` | add | "Legacy row — re-entry required" / "기존 행 — 재입력 필요" — the text status chip in the parity table's job-family cell (§8 "Legacy rows"). It exists because a legacy row's cost is not a full-population figure: the chip is the visible, non-colour-only marker that the row needs re-entry, and it is the anchor for the `legacyRowNote` tooltip/caption rather than a replacement for them. |
| `lblTargetMedian` | edit (D9) | "Target median (KRW/mo)" → "Target median (KRW/yr)" / "피인수 중위 (원/월)" → "피인수 중위 (원/년)" |
| `lblAcquirerMedian` | edit (D9) | "Acquirer median (KRW/mo)" → "Acquirer median (KRW/yr)" / "인수 중위 (원/월)" → "인수 중위 (원/년)" — matches the existing `lblBasePay` "(원/년)" convention |
| `unitNote` | edit (D9) | "Unit: KRW/month · Compensation policy decisions move to the PMI screen" → "Unit: KRW/yr (annual salary basis) · Compensation policy decisions move to the PMI screen" / "단위: 원/월 …" → "단위: 원/년 (연봉 기준) · 보상 정책 결정은 PMI 화면으로 이관" |
| `lblHeadcount` | remove | superseded by the two per-side labels above (the ≥3 wording dies with the key) |
| `paritySaved` | edit (D8) | fixes the stale "k-anonymity ≥3" wording → per-side ≥5 — the route (`route.ts:52`) and migration 0143 have enforced ≥5 since 2026-10-15 |

Drift batch (D8): the `≥3` strings and the monthly-scale placeholders are the only stale
copy the ruling found; `objective` already says "suppresses groups under 5" / "5인 미만
억제" in both locales — correct, untouched.

## 9. Tests

1. **`tests/unit/comp-harmonization.test.ts`** — rewritten around the new signatures:
   - Two-direction pins, the cases the old test got backwards: target-higher
     (85M/78M, 12 acq + 8 tgt heads) → delta `(85−78)×12 + 0×8 = 84M`; **acquirer-higher
     (78M/70M, same heads) → delta `0 + (78−70)×8 = 64M`** — the classic M&A case now
     reports its cost, where the landed code reports 0.
   - Equal medians → 0; monotonicity in each median and in each headcount.
   - ADR-0027 verification rule, now expressible: both directions strictly raise the
     harmonized cost above both sides' current run-rates
     (`harmonizedAnnualLaborCost ≥ acquirer×acqHc + target×tgtHc`, strict when medians
     differ).
   - Identity: `delta = floorCost − run-rate` (§6).
   - `harmonizationUpliftBySide`: exactly one side non-zero; signs per direction.
   - `compMedianGapPct` pins unchanged (−8.97 / +10.26 / 0 / divide-by-zero guard).
2. **`tests/unit/s9-depth-routes.test.ts`** (DB path) — the two live-route pins get the new
   body; the acquirer-higher route case asserts a positive stored delta (64M shape) instead
   of 0. Added: legacy `headcount`-only body → 400 naming the new fields; per-side
   k-anonymity 400s (4 heads on either side rejected, 5 accepted); GET returns both columns;
   audit row still `comp_benchmark.recorded`.
3. **`tests/unit/security.test.ts`** — `insertComp` helper updated to the two-column
   insert; the k=1..4 rejection tests re-aimed at each side (per-side CHECK); the
   `v_comp_anonymized` column test asserts both headcounts present and both medians absent.
4. **New `tests/unit/migration-0207.test.ts`** — the 0143-test pattern (scratch `:memory:`,
   apply-before, apply target via `splitSqlStatements`): legacy rows backfill as
   target-side/acquirer-0 with recomputed delta; SQL delta equals the lib delta on the same
   fixture; per-side CHECKs enforced on insert; the view is recreated and queryable;
   `PRAGMA foreign_key_check` clean.
5. **`tests/unit/wave0-data-contract.test.ts`** — only GETs an empty list; no change
   expected, re-run to confirm.
6. **`tests/unit/stage-tabs.test.ts`** (route segment list) and
   **`tests/scenarios/axe-sweep.test.ts`** — no semantic change; axe re-run for the widened
   table/form.
7. **Locale catalog parity tests** (ADR-0184 merge gates) — cover the six new/changed keys
   (`lblTargetMedian`, `lblAcquirerMedian`, `unitNote`, `paritySaved` among them) in both
   locales; no new test file needed.
8. **Placeholder drift** — covered by the route tests' annual-scale fixtures
   (85M/78M already in `s9-depth-routes.test.ts:118,128`): the seeds and the placeholder
   now agree on the annual basis (D9); no dedicated assertion beyond the existing pins.

## 10. Skill, ADR, and governance correction (D6)

**Scope of this PR (PM decision, 2026-12-12)**: the three artifacts of this section —
`docs/adr/0213-amend-adr-0027-comp-parity-full-population-cost.md`, its `docs/adr/README.md` row,
and the `compensation-harmonization-analysis` SKILL.md 1.1.0 amendment below (with the
corresponding registry row) — are **not** in this PR. They follow in the docs-only follow-up PR
described in §11. The skill-change request below is approved and its wording fixed; it is applied
in that PR, not redesigned here. The governance correction for T-20261209-002 (§2) stays outside
this repository either way.

- **`skills/compensation-harmonization-analysis/SKILL.md`** (1.0.0 → 1.1.0): step 4 reworded
  to the population-explicit form — "compute per side: `(floor − side median) × side
  headcount` for each of the acquirer and target populations, and sum; a row that models
  only the acquiree population (acquirer headcount 0) is the documented special case, not
  the default". Step 5 ("never present as savings") unchanged. Output format updated to name
  the per-side uplift columns. Two further sentences are part of the same 1.1.0 amendment —
  they are recorded here so the docs PR cannot miss them:
  - **Step 1 (`SKILL.md:61`)**: "k≥5 headcount **per row**" is now **per side** — each side's
    population is its own reported aggregate, so a row carries
    `acquirer_headcount` and `target_headcount`, each `0` (side not modeled) or `≥ 5`
    (`policies/group/neb-policy.md` §2.6, boundary 6; the per-side CHECK is migration
    `0207`).
  - **Step 3 (`SKILL.md:69`)**: "run both comparison directions and confirm cost rises in
    each" becomes "run both comparison directions and confirm the cost rises in each **with
    both populations modeled, and with any legacy row re-entered first**" — a target-higher
    legacy row (acquirer headcount 0) stores `0` until it is re-entered (the UI shows an em
    dash for it, not a computed `0`), so the verification rule cannot be checked on one.

  **Skill-change request (ADR-0080 form, filed by backend-engineer; approved via the
  hr-integration-agent ruling relayed by PM 2026-12-12; applied in the implementation PR)**

  - request: `amend` — step 1 of `compensation-harmonization-analysis` gains the period-
    basis sentence below (version 1.0.0 → 1.1.0 in the same PR)
  - evidence: D9 ruling (§3); the KRW/month locale drift this design corrects; the annual-
    scale test/seed fixtures
  - wording (appended to step 1): "All median figures are annual salary (연봉, KRW/yr) —
    never monthly: `comp_benchmark.annual_cost_delta` is an annual figure only when its
    median inputs are annual, and a monthly-sourced median understates the harmonization
    cost 12×."
- **ADR**: the repo convention is explicit — amendments are new records, never edits
  (`docs/adr/README.md`: "Future amendments ... require a new ADR referencing the one it
  supersedes ... not an edit to the existing record"; precedents 0189/0191/0203 "Amend
  ADR-xxxx"). ADR-0027's floor decision **stands** — this adds the population dimension the
  original record could not express, and the DB schema change is itself on the ADR trigger
  list — so: **new `docs/adr/0213-amend-adr-0027-comp-parity-full-population-cost.md`**
  (Context / Decision / Consequences; frontmatter `lang: ko` + `lang_reason: source-material`
  mirroring ADR-0027's, since it restates the 근로기준법 §94 constraint), plus its row in
  `docs/adr/README.md`. Status Proposed until the user approves at implementation; the
  acceptance record cites this design and the user's chat approval.
- **Governance correction** for T-20261209-002: recorded in this design (§2); the actual
  correction lands in the ai-workspace root repo's ticket store, driven by the workspace PM
  — not a co-newbiz file change.

## 11. Rollout (D7)

**Delivery deviation (PM decision, 2026-12-12) — two PRs, not four.** D7's four steps below were
collapsed by the PM into **two**: PR 1 carries the whole functional change (design registration,
migration `0207`, the regenerated Prisma projection, `lib/comp-harmonization.ts` 2.0.0, the route
and its validation/GET shape, `lib/api.ts`, the page, both locale catalogs, `openapi.yaml`, and
every test of §9); PR 2 is docs-only (ADR-0213 + its `docs/adr/README.md` row, the
`compensation-harmonization-analysis` SKILL.md 1.1.0 change, and the spec-registry
`implemented` flip). D7's actual requirement is that **nothing deploys between the migration and
the code**, and the collapse satisfies it more strongly than the four-step order: one release
carries the schema and every reader in a single deploy, so the window in which old code meets the
new table never exists at all rather than being closed by merge ordering. The step list below is
kept as the record of the original ordering; the step boundaries within PR 1 are now commits, not
PRs.

Ordered work, merged in this order before **one deploy**:

1. **Migration PR** — migration `0207` + regenerated Prisma projection + migration test.
   Schema-only: the old code would already break against the new table, so this PR must not
   deploy alone.
2. **Lib PR** — `comp-harmonization.ts` 2.0.0 + unit tests rewritten.
3. **Route/UI PR** — route validation and GET shape, `lib/api.ts`, page (two headcount
   fields, cost column, annual-scale placeholders per D8, legacy-row flag), locales
   (headcount-split keys, D8 ≥5 wording, D9 unit wording), openapi.yaml; route tests.
4. **Docs PR** — ADR-0213 + README row, SKILL.md, spec registration, CHANGELOG (via /sync).

**Two-PR collapse consequence (2026-12-12)**: steps 1–3 are one PR; step 4 (ADR-0213 acceptance,
the ADR README row, SKILL.md 1.1.0 and the registry `implemented` flip) is the follow-up docs PR.
The spec registration itself cannot wait for that PR — the sync-time spec-check blocks the
functional commit — so this design is registered at `status: approved` in the functional PR, and
the docs PR advances it to `implemented` with the PR number as the evidence pointer.

**Breakage if the app deploys between steps**: after the migration alone deploys, the old
route's `SELECT ... headcount` and `INSERT (..., headcount, ...)` reference a dropped column
— comp-parity GET and POST both fail (500/400), the page renders empty with an error. After
migration + lib but before route/UI, POST requests still send `headcount` and are refused.
**Therefore steps 1–3 merge before any deploy**; the release carries migration + app
together, migration applied by the deploy pipeline before routes accept traffic (ADR-0014
discipline). Rollback after new-format rows are written is backup-restore only (§5.2 window
guard). The billing-wall merge gate (`merge-gate.ts`) rules the merge as usual; protected
paths are untouched.

## 12. Risks

- **R1 Deploy window split** (§11) — comp-parity breaks between the migration and the code.
  Mitigated by the single-release rule; the release engineer's pre-hook count confirms state
  before apply.
- **R2 Backfill misinterprets legacy intent** — the target-side reading is an assumption.
  Bounded: legacy rows are flagged for re-entry, the reading is stated in UI and ADR, and no
  legacy row's stored value is silently presented as a full-population cost. **Named
  consequence — the removed cost:** a target-higher legacy row *loses* the cost it stored
  (`(target − acquirer) × headcount` → `0`, e.g. 84,000,000 → 0), because the backfill reads
  the old headcount as the acquiree side and the acquiree already sits at the floor. That is
  the one class of row whose stored figure goes down in this migration, and a bare `0` would
  read as a computed result; the mitigation is that those rows are flagged for re-entry — the
  GET `legacy_row` marker, the table's text chip and caption, and an em dash in place of the
  `0` (§5.3, §8) — and the remedy is a fresh row entered with both populations (append-only;
  the legacy row is not edited). The acquirer-higher class moves the other way and gains
  `(acquirer − target) × headcount`; the same flag covers it.
- **R3 Downstream consumers of the dropped `headcount` column** — swept by grep (§7); the
  security test and the migration test cover the remaining SQL surface. Any consumer outside
  the repo (report snapshots, exports) is not covered — none was found referencing
  `comp_benchmark.headcount`.
- **R4 Monthly-sourced medians still possible at entry** — the D9 ruling fixes the basis
  contractually (annual, 연봉) and the UI now labels and placeholder-guides it (§8); no
  numeric guard was requested, so a person can still type a monthly figure and understate
  the delta 12×. Residual risk accepted by the ruling; a validation rule would be a
  separate decision.
- **R5 MCP parity** — no MCP tool touches the surface today (verified); if one is added, it
  inherits the REST contract automatically (ADR-0011).
- **R6 Locale drift** — ko is master and catalog parity tests gate the merge (ADR-0184);
  both files change in the same commit.

## 13. Open items for the user

1. Approve D1–D9 (the table in §4). D8 and D9 arrive pre-ruled: the hr-integration-agent
   period-basis ruling was relayed by the PM on 2026-12-12 and is folded into this design
   as approved scope.
2. The ADR-0213 acceptance (Proposed → Accepted) is recorded from the same chat approval
   that approves this design.
3. If the production `comp_benchmark` row count is non-trivial (pre-hook count at deploy),
   decide whether a re-entry campaign precedes the release or rides behind the flag.

## References

- `app/web-next/lib/comp-harmonization.ts` (working tree, 2026-12-12)
- `app/web-next/app/api/projects/[id]/comp-parity/route.ts` (working tree)
- `tests/unit/comp-harmonization.test.ts`, `tests/unit/s9-depth-routes.test.ts`,
  `tests/unit/security.test.ts`, `tests/unit/migration-0143.test.ts` (working tree)
- `db/migrations/0143_bc_line_end_year_comp_cohort5.sql`,
  `db/migrations/0206_value_chain_link_supersede.sql` (rollback-block convention)
- `docs/adr/0027-compensation-harmonization-upward-bias-default.md`,
  `docs/adr/0174-total-investment-and-s8-handoff.md`, `docs/adr/README.md` (amendment
  convention)
- `skills/compensation-harmonization-analysis/SKILL.md`
- `/Users/techcross/git/ai_workspace/tickets/governance/T-20261209-002.yaml` (read-only)
- Design-doc pattern: `docs/designs/2026-12-09-value-chain-link-supersede-design.md`,
  `docs/designs/2026-12-12-s1-consistency-design.md`
