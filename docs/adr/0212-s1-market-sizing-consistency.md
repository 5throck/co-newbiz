---
lang: en
---

# ADR-0212: S1 market-sizing consistency — one source, stop on model-call failure, check before save, correction with full recomputation

- Status: Accepted (2026-12-12, approved by the user by chat, same day: the design in full, decisions 1 to 5 and the slice split); implementation pending
- Date: 2026-12-12
- Deciders: workspace owner (human decision, chat approval); New Business Review Lead (PM, ADR approval)
- Reviewers: quant-methodologist (design); platform-lead (ADR, technical review); backend-engineer, frontend-engineer (implementation, pending dispatch)
- Design of record: `docs/designs/2026-12-12-s1-consistency-design.md` (spec `2026-12-12-s1-consistency-design`, status `approved`); decision record `DEC-20261212-06`
- Related: ADR-0005 (run versioning), ADR-0012 (audit log append-only), ADR-0014 (migration discipline), ADR-0017 (automatic re-analysis and notification), ADR-0092 (S1 market-sizing schema, `failed` status, seed route), ADR-0126 (S1 chain direction to `proxy_link` bridge), ADR-0131 (rerun protects the prior version), ADR-0132 (LLM failure preserves prior data beyond S1), ADR-0179 and its 2026-10-17 amendment (scope compatibility, one-way S1 to S2), ADR-0180 (entry-market S2 promotion), ADR-0189 (scheduler model), ADR-0190 (notification delivery), ADR-0211 (generated `schema.prisma`)
- ADR trigger: DB schema change (one new table, `market_sizing_propagation`), per `docs/context.md` schema-governance baseline and `docs/adr/README.md` trigger list. The stop rule also changes a stated operating principle (the platform runs without an LLM) for one pipeline.
- Cross-reference (2026-12-15): ADR-0217 (`docs/adr/0217-s1-single-source-pinning.md`, as amended 2026-12-15) **amends/narrows this ADR's decisions 1 and 4** — segment CAGR authority is the external segment source rather than the step 4 cell proposal, and correction of a pinned matrix is restricted by `PIN_ANCHOR_MISMATCH` / explicit unpin. This ADR's decisions above are otherwise unchanged; see ADR-0217 for the revised rules.

## Context

The S1 market-sizing pipeline estimates a region-by-segment matrix in eight steps. Four defects were found in how the numbers are produced and corrected.

- **Two independent estimates on one screen.** Step 3 estimated region weights and segment mixes; step 4 estimated a growth rate, a scenario band and a baseline value for every cell. The region table read the step 3 weights and the cell band read the step 4 cells, so two tables showed different shares for the same region. The step 3/4 reconciliation design (`docs/designs/2026-12-12-step3-4-reconciliation-design.md`, `DEC-20261212-03`) derives the cells from the weights instead. That implementation is on a working branch and has not landed.
- **Identical region values without a flag.** Nothing checked before save that a stored matrix is consistent. The `seed` route checked structure only, so any numbers could be stored. Matrices stored before the reconciliation could disagree structurally, and no screen said so.
- **A failed model call produced a fallback matrix.** A call that returned `null` did not stop the run: step 3 fell back to equal weights for all six regions, step 4 fell back to 0.05 growth for every cell, and a failed step 2 with no web excerpt produced a $1.0B anchor. The result was stored as `completed`. With no model configured, the whole run was synthesized and stored the same way. The only marks were the `synthesized` flag and a chip in the list. In a protected rerun, an exception set `status='failed'` without checking whether a prior version existed, which hid the prior version from every reader of the latest completed version.
- **No way to correct one number.** There was no screen and no route to change an anchor, a weight, a mix or a growth rate. The only bypass was `seed`, which stores a supplied matrix as a new version without re-deriving the cells, without recomputing the derived figures, and without recording who changed what and why.

Two further defects are included: a malformed growth-rate cell (a string, `NaN`) is stored as 0 and labelled as model-provided; band overrides have no range limit.

## Decision

The design holds the detail. This record states the decisions at ADR level.

1. **One source.** The step 3 region weights and segment mixes are the only source of the share structure. Every baseline cell is derived from the anchor, the normalized weights and the normalized mix. The step 4 call supplies growth rates and band overrides only. The derivation is one pure function, shared by the pipeline and the correction route. Where this design and the step 3/4 reconciliation design differ on the derivation, the reconciliation design governs.
2. **A failed model call stops the analysis.** The run ends as a failure and no matrix version is stored. The rule applies to every tracked JSON call in the pipeline, including the steps before the quantitative ones, because a failed step 1 changes the segment axis and a failed step 2 sets the anchor. It also applies when no model is configured: the run does not start. Three web-excerpt extraction calls and the step summaries stay outside the rule. The failure record carries the step and the cause (`not_configured`, `misconfigured`, `provider_error`, `unparseable`) and an audit row is written. In a protected rerun the analysis stays `completed` with its previous version. No pipeline-level automatic retry is added.
3. **A consistency check runs before save.** A pure function checks the weight sum, the mix sums, the cell total against the anchor, the region share computed from the cells against the stored weight, the growth-rate range and finiteness, and that the cell keys match the segment axis. A violation refuses the save. In the pipeline it is a failure that names a system defect. In the correction route and in `seed` it is a `422` with the violation list. Stored matrices that predate this change are checked when they are read and shown with a non-blocking warning; they are not rewritten.
4. **Correction is one write path that recomputes everything derived.** A person changes inputs only: the anchor, a region weight, a segment mix, or a cell growth rate. The server re-derives every cell, recomputes the stored figures that depend on the cells, marks degenerate regions again, runs decision 3, and saves the result as a new version (N+1). A person sees a before-and-after preview first. Text written by the model is kept and gets a machine note; model proposals are not touched. The correction record (who, when, reason, from and to values, renormalized values) is stored in the matrix payload, and one audit row is written per correction. No table is added for the history.
5. **Propagation, segment references and parallel work.** A correction creates one propagation item for each industry one and two hops away, in the same transaction, by two flat reads of the active `proxy_link` rows. The update of a neighbour is started by a person. Segment references that no longer match the linked version's segment axis are marked when they are read. Several industries are re-analysed as jobs on the existing `execution_job` queue, one job per analysis, with a per-analysis lock.

Two defect fixes ride with slice 1: a malformed growth-rate cell is treated as a missing value (0.05 and the region origin `fallback`), not as 0; a band override outside `0 <= down <= c <= up <= 0.25` is rejected and not stored.

**Slices.**

- **Slice 1 (first):** decision 2; decision 3 for the pipeline, the correction route and `seed`; the legacy warning banner; extraction of the derivation and the step 5 arithmetic into pure functions; the correction route for anchor, weight and mix, with the change record and the preview; the two defect fixes; the first part of decision 5 (the propagation table and item creation, the list chip and the propagation panel, single re-analysis from an item, the segment axis check in decision 3, the read-time segment reference check, and the fix that stops a growth proposal for a segment outside the chosen scope).
- **Deferred, larger part of decision 5:** bulk apply on the job queue with the job status screen, the conditional lock in the rerun job handler and idempotent retry, batch and cost limits, HTTP 429 handling, the S2 target-scope segment validation, a segment-axis change tool, and the marking of outputs generated before a correction.
- **Slice 2:** cell-level growth-rate and band override editing, the change-history screen, and the marking of outputs generated before a correction.

Three rulings of the same day are recorded separately and are not part of this ADR's design: S2 target-scope segment codes are rejected when they are not in the linked S1 version's segment axis (`DEC-20261212-08`; its implementation sits in the deferred part above); the forward-demand growth rate passed into another industry's analysis becomes a cell-size-weighted mean, as its own change (`DEC-20261212-09`); the session-log archive is tracked in git again (`DEC-20261212-10`).

## Alternatives considered

- **Detect disagreement and flag it, keeping both estimates.** The two surfaces would still show different shares for the same region; a flag does not make the numbers agree.
- **Stop only on the quantitative steps.** A failed step 1 changes the segment axis, and a failed step 2 can set a $1.0B anchor. Both are inaccurate market information of the kind the rule exists to prevent.
- **Keep the not-configured mode as a labelled synthesis run.** The design's first draft recommended this. The user rejected it: a stored synthesized matrix reads as a finished analysis.
- **Block reading legacy matrices.** Stored matrices are read-only data and this change does not alter them; blocking would also stop the S2 and later reads of the latest completed version.
- **Correct the edited value only.** The derived figures would then disagree with the cells, which is the defect this ADR removes.
- **Correct through `seed`.** `seed` registers a supplied matrix as is; it does not re-derive or recompute, and it records no reason.
- **Rewrite the neighbour's stored version on correction.** No numeric path flows from one industry's stored figures into another's stored figures today; the neighbour's re-analysis reads the corrected version when a person starts it.
- **A new table for correction history.** Versions are immutable snapshots and the record belongs with the snapshot; a table can be added later if a query need appears.

## Consequences

- **The sizing analysis no longer runs without a model.** With no provider configured, the run fails at once and records that the model is not configured. For this pipeline only, this reverses the principle in the comment at the top of `app/web-next/lib/llm.ts` (lines 8-10): callers fall back to deterministic synthesis and "the platform must stay fully functional without an LLM". The comment changes with the implementation; the other callers keep the synthesis fallback. ADR-0131 and ADR-0132 are narrowed for this pipeline, not superseded: their other decisions and their other surfaces stand.
- **Two existing test contracts change,** and the design lists more that the not-configured case affects: the "T1 carve-out" test in `tests/unit/sizing-matrix-guard.test.ts` (line 207) and the "step 3 success + step 4 failure" test (title in Korean) in `tests/unit/market-sizing-web-grounding.test.ts` (line 1077) fix the old store-on-failure behaviour. The unit and end-to-end CI jobs run without a model key; tests that need a completed matrix must use the stub pattern or `seed`.
- **Protected rerun.** The promise of ADR-0131 now also holds when the pipeline throws: the catch block decides by the state read at the start of the run. The completion-time check that ADR-0131 added (`hadLlmFailure` with a protected rerun) is removed because a failed call no longer reaches it.
- **Existing stored matrices are untouched.** No migration, backfill or rewrite. They get a non-blocking warning when read. A legacy matrix stored before the reconciliation can still show a disagreement between its tables until a person re-analyses or corrects it.
- **Correction history lives in the matrix payload.** It is carried forward into each corrected version and it is not queryable by table. The audit trail is in `audit_log`.
- **Propagation never rewrites a neighbour's stored version.** It creates items and a person starts the update. This is a deliberate exception to ADR-0017's automatic re-analysis for S1 sizing: no re-analysis starts without a person. A neighbour sees the corrected numbers only after its own re-analysis.
- **One additive migration** (ADR-0014): `market_sizing_propagation`. `schema.prisma` is regenerated in the same PR (ADR-0211).
- **Audit rows are inserts only** (ADR-0012): one for a model-call failure, one per correction.
- **A corrected version is a new immutable version** (ADR-0005). The strict one-way S1 to S2 rule of the ADR-0179 amendment is kept: a correction changes S1, and S2 follows when a person re-derives.
- **The rerun job queue.** ADR-0189 keeps `execution_job` out of the scheduler; the deferred bulk apply uses it for what it was built for, long-running jobs with resource classes, and does not make it a scheduler queue. The propagation panel is the only surface for propagation items; the `notification` table of ADR-0190 is not used in slice 1.
- **Accessibility impact.** The change adds a warning banner, list chips, a propagation panel and a correction preview. Status is carried by text and an icon, never by colour alone; the preview tables mark changed and renormalized cells with different text markers. The design doc carries the detail.
- **Cost and limits.** The LLM layer has no quota, circuit breaker or cost cap; the deferred part adds a batch limit. On a machine without a job worker, bulk jobs wait; slice 1 uses the immediate re-analysis route for a single item.

## Acceptance record

- Approver: the workspace owner (user), chat 2026-12-12, approving the design in full. Recorded in `DEC-20261212-06`.
- Basis: chat approval of the design as written, including the slice split and the two defect fixes. This record does not claim that the approver reviewed this ADR text separately.
- Wording: the agent (platform-lead) drafted this record from the approved design. The decisions, the slices and the consequences restate the design; the Relations list and the Alternatives section are the agent's wording.
- Implementation status: nothing implemented at the time of this record.
