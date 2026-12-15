# Design: S1 industry deletion cascades all referencing rows

- Date: 2026-09-14
- Status: implemented
- Related: ADR-0129 (link soft-retire), `2026-09-14-s1-industry-list-relation-grouping-design.md`

## Problem

User report: after removing every visible value-chain relation of an industry (`유압식 브레이커`), industry deletion still failed with the generic 409 "referenced by other data" error. Diagnosis on the live DB found three distinct blockers the UI gives no way to clear:

1. **Retired `proxy_link` rows (9)** — the UI's link "removal" is a soft retire per ADR-0129 (`status='retired'`, row kept for audit). Retired rows keep their FK to `md_industry`, so from the user's perspective removed links still block deletion.
2. **One active legacy-untagged `proxy_link` row** — an ADR-0126-era structural row with `relation IS NULL`. It never appears in the removable relation list (only in the `legacyUntagged` review queue), so it is effectively invisible as a blocker.
3. **Project-domain rows with no removal path** — `project_industry` binding (1) and a project `value_chain_link` edge (1) referencing the industry. The API surface has no unbind/delete for either, so blocking on them is a permanent dead end: the industry could never be deleted.

## Approach

`DELETE /api/market-overview/industry/{id}` now cascades every direct `md_industry` reference inside its existing transaction, instead of relying on the FK constraint to refuse:

- existing: `market_sizing_version`, `market_sizing_analysis`, un-promoted `opportunity` cleanup (unchanged)
- new: `project_industry` (after nulling `superseded_by` self-references pointing at deleted bindings), `value_chain_link`, `proxy_link` (retired, active, and legacy-untagged alike), `proxy_chain`, `fact_industry`, `chain_node_sensitivity`, `structure_simulation_result`, `pipeline_run`

Rationale: the industry master row is the FK anchor — no child row is meaningful once it is gone, and several child tables have no individual removal UI, so "block and tell the user to clean up" cannot terminate. The original behavior for promoted opportunities (keep the row and null `market_scope`) was **superseded by the 2026-12-15 revision below**: promoted usage now fails closed with 409. Each cascade step's row count is recorded in an audit log entry (`action=industry_delete`) to preserve the traceability the soft-retire path was protecting.

The UI confirm dialog text was updated to state the actual scope (see the 2026-12-15 revision for the current wording): analyses/versions, external references, and unpromoted S2 opportunities/derivatives are deleted together; promoted usage blocks deletion.

Verification of the cascade was done on a `.backup` copy of the live DB with `PRAGMA foreign_keys=ON`, deleting the reported industry (`유압식 브레이커`): all statements succeeded, `PRAGMA foreign_key_check` returned no violations, and zero referencing rows remained. The live DB was not touched during verification.

## Verification

- `bunx tsc --noEmit` clean.
- DB-copy cascade test as described above (`delete-ok`, empty `foreign_key_check`) — deleting the reported industry (`유압식 브레이커`).
- Manual check pending on the live app: deleting the industry now returns 200 and the list refreshes without it.


## Revision 2026-12-15 — 3-tier policy and expanded cascade

### Policy

The deletion endpoint now enforces a 3-tier usage policy instead of silently
unlinking a promoted opportunity:

1. **No S2 usage** — the S1 industry and every S1-owned row are deleted
   (analyses/versions, `market_external_reference`, `market_sizing_run_failure`,
   `market_sizing_waiver`, propagation batch items/propagation rows,
   `industry_driver_calibration`, `calibration_sweep_result`,
   `calibration_escalation`, `fact_market_country_observation`,
   `market_country_label_unresolved`, `segment_axis_remap`), on top of the
   existing direct industry cascades (`project_industry`, `value_chain_link`,
   `proxy_link`, `proxy_chain`, `fact_industry`, `chain_node_sensitivity`,
   `structure_simulation_result`, `pipeline_run`). Deletion must succeed with
   no hidden FK blocker.
2. **Unpromoted S2/S3 only** — opportunities with `project_id IS NULL` linked by
   `industry_id`, legacy `market_scope = industry.name_ko`, or S1
   analysis/version references are cascaded together with all transitive
   S2/S3 child rows in FK-safe order: route decisions and scores,
   brownfield targets/evidence/criteria/eval state/capability judgements/
   eval draft runs/items/versions/proposal ignores, synergy analyses and
   versions/linkage/curation, entry markets and steps/fx/competitive rows,
   target scopes and regions/segments/countries, opportunity sketch versions,
   entity establishment steps and events, opportunity deal shape evaluations,
   investment simulation runs, deal intake, greenfield assessments,
   investment decisions, portfolio entries, and entity-keyed decision records.
   Each cascade step's row count is recorded in the `industry_delete` audit
   `cascade` map; `PRAGMA foreign_key_check` runs before `COMMIT` and any
   violation rolls the whole transaction back.
3. **Promoted project / confirmed downstream artifact** — if any promoted
   opportunity (`project_id IS NOT NULL`, matched by industry id, legacy
   market_scope, analysis/version refs, or child artifact version refs), linked
   `md_project` (`source_opportunity_id` or promoted `project_id`),
   `business_case_model` (S1 version ref or target from an industry-linked
   brownfield target), `gate_decision_s1_reference`, promoted-opportunity
   `entry_market`, `s5_plan_pin` (append-only confirmed plan), or a
   project-level artifact pointing at an industry-linked brownfield target
   exists, the request fails closed **before any write** with `409
   industry_in_use` and
   `details = { reason: "promoted_usage", usage: { promoted_opportunities?,
   projects?, business_case_models?, gate_decision_s1_references?,
   entry_markets?, s5_plan_pins? } }`. Nothing is deleted or unlinked.

### Cascade/order notes

- Self-referencing FKs are cleared explicitly where mutable
  (`market_sizing_analysis.after_analysis_id`,
  `market_external_reference.superseded_by`,
  `project_industry.superseded_by`, `route_decision.superseded_by`,
  `opportunity_deal_shape_evaluation.superseded_by`). `value_chain_link` and
  `s5_plan_pin` append-only triggers are respected (no illegal UPDATE/DELETE).
- `brownfield_eval_draft_version` is immutable and its trigger only allows
  deletion through the `brownfield_target` `ON DELETE CASCADE`; draft run
  items/eval state are removed first, the target is deleted, and the cascaded
  draft-version count is recorded.
- `gate_decision`, `gate_decision_snapshot`, `gate_decision_s1_reference`, and
  `gate_brief_record` are append-only (ADR-0186) and are never deleted; a
  `gate_decision_s1_reference` pinning a version of this industry blocks
  deletion via tier 3. `s5_plan_pin` is append-only and likewise blocks via
  tier 3 rather than being cascaded.
- Explicit DELETE statements only; `PRAGMA foreign_keys=OFF` is never used.
  Running-analysis guard (`409 analysis_running`) is unchanged.

### Verification

- `bun test tests/unit/industry-delete-cascade.test.ts` — 3/3 pass
  (S1-only delete; unpromoted cascade with audit counts and clean
  `PRAGMA foreign_key_check`; promoted 409 fail-closed with usage details and
  no row changes).
- Scratch-copy verification against a `sqlite3 .backup` copy of the live DB
  (live DB untouched): deleting real S1-only (`[시연] 발전소 OT 보안`) and
  unpromoted (`드론`, `청정수소 발전사업`, `데이터센터 비상전원 시험서비스`)
  industries returned 200 with empty `PRAGMA foreign_key_check`; promoted
  industries (`원자력 발전소`, `교통 신호장치 제조업`) returned 409
  `industry_in_use` with `promoted_usage` usage lists and no changes.
