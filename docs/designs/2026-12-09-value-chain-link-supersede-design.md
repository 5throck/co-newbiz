---
lang: en
date: 2026-12-09
status: implemented
owner: platform-lead (design), data-architect (schema review), dba (migration and production check), backend-engineer (API and readers), frontend-engineer (UI), security-engineer (revise authorization review), quant-methodologist (reader semantics), pm (dispatch)
related: docs/adr/0210-value-chain-link-supersede.md, docs/adr/0209-server-side-duplicate-protection.md, docs/designs/2026-12-09-server-side-idempotency-design.md, docs/designs/2026-12-09-value-chain-topology-edge-direction-design.md, ADR-0005, ADR-0011, ADR-0012, ADR-0014, ADR-0025, ADR-0054, ADR-0056, ADR-0058, ADR-0069, ADR-0070
spec: 2026-12-09-value-chain-link-supersede-design
---

# Design — Revising a Judged Value-Chain Link (Supersede Path)

> **Approval**: Decisions D1-D12 and ADR-0210 approved by the user on 2026-12-09. Implementation is sequenced in bundles A to E, in order (this design last); status moved to `implemented` on 2026-12-10 (PRs #1092, #1093, #1094).

> **Status**: Approved. ADR: `docs/adr/0210-value-chain-link-supersede.md` (Accepted). No database was opened for this design (dev or production); all anchors were read from the repository at `5f600634`.

> **Dependency**: The data-architect and quant-methodologist review of whether `direction` belongs in the edge key (ADR-0209 open question 1) is running in parallel. This design assumes the ADR-0209 key `(project_id, from_industry_id, to_industry_id)`. D4 states what changes if the review puts `direction` into the key.

## 1. Problem

Since ADR-0209 (PRs #1064/#1065), `value_chain_link` has a unique index on `(project_id, from_industry_id, to_industry_id)` (`db/migrations/0204_value_chain_link_unique_edge.sql:32-33`) and an application check in the write transaction (`db/repositories/value-chain-link.repository.ts:138-143`, `:182-183`). An analyst who needs to revise an edge (new elasticity, lag, grades or evidence) has no path:

- `POST /api/projects/[id]/value-chain-links` returns `409 duplicate_link` with `details.existing_link_id` and the text "revising an existing link is not supported yet" (`app/web-next/app/api/projects/[id]/value-chain-links/route.ts:76-80`).
- There is no PUT, DELETE or edit route, and the S9 page has no edit action (`app/web-next/app/projects/[id]/proxy-chain/page.tsx:243-268`).

Before ADR-0209, a revision was appended as another row and readers took the worst or maximum value across rows (`db/lib/snapshot-filler.ts:266-305`), so the old row silently won; the structure simulation failed on the repeated pair (`python/structure_sim.py:126-131`). ADR-0209 replaced that silent misreading with an explicit refusal and recorded the supersede path as the follow-up (ADR-0209 Decision 1, last sentence; Consequences, second bullet).

## 2. Evidence (read at `5f600634`)

| # | Anchor | Finding |
|---|---|---|
| E1 | `db/migrations/0033_pk_not_null_rebuild.sql:1374-1395` | Current columns: id, project_id, from/to industry, direction, eight numeric/grade value columns, evidence_ref, assessed_at. **No `assessed_by` column**: who judged a link is recorded only in `audit_log` (`repository.ts:205`). |
| E2 | `db/migrations/0204_value_chain_link_unique_edge.sql` | Non-partial unique index `ux_value_chain_link_edge`; reversible by `DROP INDEX`. |
| E3 | `db/migrations/0021_project_industry_binding.sql:76`, ADR-0054, ADR-0056 | Supersede pattern: `superseded_by` self-reference + partial unique live index `WHERE superseded_by IS NULL`; reader contract "live = `superseded_by IS NULL`"; supersede sequence "successor born non-live, predecessor retires, successor goes live" (ADR-0056 `bindIndustry`); retire as a self-reference signature (`superseded_by = id`, ADR-0056 `retireIndustry`). |
| E4 | `db/migrations/0191_external_reference_supersede.sql` | Most recent precedent: additive `superseded_at` + `superseded_by` columns via `ALTER TABLE ADD COLUMN`; rows never deleted. |
| E5 | `db/lib/access-control.ts:37-44`, `db/migrations/0033...:178-192` | `audit_log` has `(id, actor_user_id, action, target, created_at)` only, plus a no-delete trigger. It **cannot hold old/new values**; a change in that shape would touch an ADR-0012 table. |
| E6 | `db/client.ts:105`; `db/migrate.ts:7-15` | `foreign_keys = ON` on every connection; each migration runs in one transaction unless it opts out. |
| E7 | `db/lib/value-chain-topology.ts:30-34` | Reads all rows of the project. |
| E8 | `db/lib/structure-simulation.ts:203-207` → `python/structure_sim.py:117-131` | Reads all rows; Python raises on a repeated ordered pair. |
| E9 | `db/lib/snapshot-filler.ts:266-269` | `SQL_LINK_ROWS` reads all rows (Family B: HHI, fit, switching). |
| E10 | `app/web-next/app/api/projects/[id]/proxy-chain/route.ts:29-36, 44-48, 53-57` | Three queries over `value_chain_link` (link list, proxy-link EXISTS filter, chain target set). The third already filters `project_industry` by `superseded_by IS NULL`. |
| E11 | `app/web-next/app/api/market-overview/route.ts:80` | Cross-project summary tile `COUNT(*) FROM value_chain_link`. |
| E12 | `app/web-next/app/api/market-overview/industry/[industryId]/route.ts:462` | Industry DELETE cascades `DELETE FROM value_chain_link WHERE from_industry_id = ? OR to_industry_id = ?` (hard delete, existing behaviour). |
| E13 | `app/web-next/app/api/market-overview/value-chain-graph/route.ts:18-24, 41-71` | Reads **`proxy_link`**, not `value_chain_link`. Tolerates cycles on purpose (comment `:41-44`). |
| E14 | `mcp/co-newbiz/tools/stage-tools.ts:102-122` | `get_value_chain_graph` → value-chain-graph route (proxy_link); `record_chain_link` → `/api/market-overview/industry/{id}/chain-links` (proxy_link). **No MCP tool reads or writes `value_chain_link`.** |
| E15 | `repository.ts:136-141, 177, 209, 210-214` | `findEdge` and `listLinks` read all rows; replay looks the stored resource up through `listLinks(...).find`. |
| E16 | `app/web-next/lib/idempotency-key.ts:51-72`; `page.tsx:148-155` | The client treats `duplicate_link` as informational and keeps the typed values on screen. |
| E17 | `grep` over `app`, `db`, `python`, `scripts`, `mcp` | Other references are comments or text only (`db/lib/evidence-ref.ts:30`, `scripts/co-newbiz/calibrate.ts:10`, `components/stages/market/types.ts`, `lib/library.generated.ts`, locales). No export or IC-package code reads `value_chain_link`. |

## 3. Data model (D1, D2, D3)

### 3.1 Columns

Added by one migration (next free number at implementation time; `0205` at authoring):

| Column | Type | Meaning |
|---|---|---|
| `superseded_by` | `TEXT REFERENCES value_chain_link(id)`, NULL | NULL = live. Successor id = revised. Own id = retired without successor (ADR-0056 signature). |
| `superseded_at` | `TEXT`, NULL | ISO-8601 moment the row stopped being live (ADR-0002 text timestamps). |
| `superseded_actor` | `TEXT`, NULL | User id that revised or retired the row. |
| `supersede_reason` | `TEXT`, NULL | Why the row was revised or retired (required non-empty by the API). |
| `assessed_by` | `TEXT`, NULL | User id that recorded the row. NULL for legacy rows (none exist as of 2026-12-09); the repository always fills it for new rows. |

Live predicate (reader contract, same words as ADR-0054): **live = `superseded_by IS NULL`**. A row is never deleted by this path, and its value columns never change after insert.

Index changes:

- Drop `ux_value_chain_link_edge`; create `ux_value_chain_link_edge_live ON value_chain_link(project_id, from_industry_id, to_industry_id) WHERE superseded_by IS NULL`.
- Keep `idx_value_chain_link_project`.

### 3.2 Immutability trigger (D3)

`value_chain_link_append_only` (BEFORE UPDATE): aborts when any value column (`project_id`, endpoints, `direction`, the eight value columns, `evidence_ref`, `assessed_at`, `assessed_by`) changes, or when the row already has `superseded_at IS NOT NULL` (a retired or superseded row is frozen). The only legal updates are the lifecycle transitions in 4.3. This makes the append-only promise hold for every writer, not only the repository. No code updates `value_chain_link` today (E17), so no current writer is affected.

### 3.3 Migration (ADR-0014)

```
-- @reversible: conditional (see ROLLBACK-SQL)
-- pre-check: named CHECK guard (0204 style) — no two LIVE rows share an edge
ALTER TABLE value_chain_link ADD COLUMN superseded_by TEXT REFERENCES value_chain_link(id);
ALTER TABLE value_chain_link ADD COLUMN superseded_at TEXT;
ALTER TABLE value_chain_link ADD COLUMN superseded_actor TEXT;
ALTER TABLE value_chain_link ADD COLUMN supersede_reason TEXT;
ALTER TABLE value_chain_link ADD COLUMN assessed_by TEXT;
DROP INDEX IF EXISTS ux_value_chain_link_edge;
CREATE UNIQUE INDEX ux_value_chain_link_edge_live ON value_chain_link(project_id, from_industry_id, to_industry_id) WHERE superseded_by IS NULL;
CREATE TRIGGER value_chain_link_append_only BEFORE UPDATE ON value_chain_link ...;
```

- Safe with rows present: every existing row gets `superseded_by = NULL` (live). Because `0204` already guarantees one row per edge, the partial index cannot fail; the guard only turns an unexpected failure into a named abort (transaction rolled back, nothing changed, later migrations pending, as in `0204`).
- No data deletion, no backfill. `assessed_by` stays NULL on legacy rows (backfilling it from `audit_log.target` is possible but not proposed: nothing reads it for legacy rows and the table is empty).
- Rollback SQL (in the file's `ROLLBACK-SQL` block): `DROP TRIGGER value_chain_link_append_only; DROP INDEX ux_value_chain_link_edge_live; CREATE UNIQUE INDEX ux_value_chain_link_edge ...` (the 0204 index) and the five `ALTER TABLE ... DROP COLUMN`. **Re-creating the 0204 index is only possible while no superseded row exists.** Once a revision has been written, rollback is code-only (old code reads all rows again and would double-count, so it must not be deployed) or a pre-deploy backup restore with user approval. The pre-hook records `SELECT COUNT(*) FROM value_chain_link WHERE superseded_by IS NOT NULL` (read-only) so the release engineer knows which rollback is open.
- Pre-hook: confirm `ux_value_chain_link_edge` exists (0204 applied). Post-hook: `GET /api/health` 200; `sqlite_master` has the new index and trigger and no longer has `ux_value_chain_link_edge`.

## 4. API (D4–D8)

### 4.1 Routes (D4)

| Route | Purpose |
|---|---|
| `POST /api/projects/[id]/value-chain-links/[linkId]/revisions` | Revise a live link: creates the successor, supersedes `linkId`. `201` with `data.link` (successor) and `meta.superseded_link_id`. |
| `POST /api/projects/[id]/value-chain-links/[linkId]/retire` | Retire a live link without successor (wrong edge, edge no longer judged to exist). `200` with `data.link` (the retired row). |
| `GET /api/projects/[id]/value-chain-links` | Unchanged default: **live rows only**. `?history=1` returns all rows with lifecycle fields, ordered by edge then `assessed_at`. |
| `POST /api/projects/[id]/value-chain-links` | Unchanged; `409 duplicate_link` message now says "revise the existing link" and keeps `details.existing_link_id` (the live row). |

`linkId` in the path doubles as optimistic concurrency: the caller states which row it saw. PUT on `[linkId]` was considered and rejected: the resource id changes on every revision (append-only), which PUT semantics do not describe, and a PUT invites in-place update.

### 4.2 Revision body (D5)

Full replacement of the value fields, not a patch: `direction`, `elasticity`, `lag_months`, `correlation`, `r2`, `pass_through_rate`, `pass_through_lag_months`, `concentration_hhi`, `switching_cost_grade`, `substitution_threat`, `evidence_ref`, plus required `reason`. An omitted value field is stored as NULL; the UI pre-fills every field from the live row. `from_industry_id`/`to_industry_id` are taken from the old row; if the body carries them and they differ, `400 edge_immutable` (changing an endpoint is retire + create). `direction` may change while it is not part of the key; if the parallel review puts it into the key, it becomes immutable on revise in the same way. Validation is the existing `validateLinkInput` (ADR-0058 evidence form included).

### 4.3 Write sequence (one `immediate` transaction, repository)

Revise: purge expired idempotency rows → replay lookup → load `linkId` by id **and** project (absent: `404 link_not_found`) → not live: `409 link_superseded` with `details.current_link_id` (live row on the same edge, or NULL if retired) → validate → no value changed: `422 revision_unchanged` → INSERT successor born non-live (`superseded_by = own id`, `superseded_at` NULL) → UPDATE predecessor `superseded_by = successor, superseded_at, superseded_actor, supersede_reason` → UPDATE successor `superseded_by = NULL` → audit → store idempotency key. This is the ADR-0056 three-step order that the partial index forces, with no FK deferral; the trigger allows exactly these transitions (successor's `superseded_at` is still NULL; predecessor's was NULL).

Retire: same guards → UPDATE target `superseded_by = id, superseded_at, superseded_actor, supersede_reason` → audit → key.

Repository changes that ride with this: `findEdge` filters live rows; `listLinks(db, projectId, { history })` defaults to live; replay resolves the stored resource through a new `getLinkById` that ignores liveness, so a replay of a create whose row was later revised returns the stored row (with its `superseded_by`) as `200`, not `409 idempotency_resource_gone`. The unique-violation backstop (`repository.ts:192-198`) maps to `409 link_superseded` on the revise path (a concurrent revise won).

### 4.4 Idempotency (D6, consistent with ADR-0209)

Optional `Idempotency-Key` on both new POST routes, same format and storage (`request_idempotency`). Operations `value_chain_link.revise` and `value_chain_link.retire` (code constants; no schema change since the table has no CHECK on `operation`). The request hash covers project id, `linkId`, and the normalized body including `reason`. Replay: `200` with the stored resource (successor for revise, retired row for retire) and `meta.idempotent_replay: true`. Same key with a different body: `422 idempotency_key_reused`. Replays, 4xx and 409 write no audit row and change nothing. The client keeps one key per form state, as in ADR-0209 Decision 8.

### 4.5 Who may revise (D7)

Same gate as create: authenticated, CSRF double-submit for cookie sessions, bearer `write` scope, role analyst or higher (viewer `403 role_required`), project visible via `visibleProject(auth, id)` (closed and deleted projects excluded, as for create). Any eligible project member may revise or retire any live link, not only its original assessor; the actor is recorded on both rows and in the audit log. Agents act with the calling user's permissions (non-negotiable boundary 1); there is no agent identity.

### 4.6 Error codes (new ones localized in `errors.codes`, en and ko; OpenAPI and `docs/architecture/api-spec.md` updated)

`404 link_not_found` · `409 link_superseded` (`details.current_link_id`) · `400 edge_immutable` · `400 supersede_reason_required` · `422 revision_unchanged` · existing `400 link_rejected`, `400 invalid_idempotency_key`, `422 idempotency_key_reused`, `409 idempotency_resource_gone`, `403 role_required`. `link_not_found` is returned for a link id of another project too, so ids never confirm cross-project existence.

### 4.7 Audit (D8)

Same transaction as the row changes. `value_chain_link_revise` with target `<project_id>:<old_id>-><new_id>`; `value_chain_link_retire` with target `<project_id>:<old_id>`. `audit_log` cannot carry values (E5), and widening it is not proposed: the **old and new values are the two immutable rows themselves**, which the trigger keeps unchanged and nothing deletes on this path; the audit entry records who, when and which pair. The history view (5) renders the field-level difference from the rows. `audit_log` is not updated or deleted (ADR-0012 unaffected).

## 5. Readers (live filter) and history display (D9)

| Reader | Change |
|---|---|
| `db/lib/value-chain-topology.ts:32` | add `AND superseded_by IS NULL` |
| `db/lib/structure-simulation.ts:205` (feeds `python/structure_sim.py`) | add the filter; Python unchanged, its repeated-pair raise stays as a guard |
| `db/lib/snapshot-filler.ts:266` | add the filter; worst-of/max over live rows only |
| `proxy-chain/route.ts:35, 46, 55-56` | live filter on all three; the S9 page fetches history separately (`GET ...?history=1`) |
| `market-overview/route.ts:80` | count live rows only (the tile means "links in force") |
| `repository.ts` `findEdge`, `listLinks` | live by default (4.3) |
| `market-overview/industry/[industryId]/route.ts:462` | no change: a supersede chain never changes the edge, so one statement deletes the whole chain and the self-FK is checked at statement end. Add a regression test (D11 note) |
| MCP | no tool touches `value_chain_link` (E14); nothing to change. A revise tool would be a new MCP tool scope (ADR trigger) and is out of scope (D10) |
| Exports / IC package | none read the table (E17) |

Past results: RAG snapshots and `structure_simulation_result` rows already written keep the values they were computed with (ADR-0005 discipline: completed runs are not rewritten). A revision changes only the next run. The S9 page shows a note after a successful revise: "Re-run the structure simulation and RAG recompute to use the revised link." An automatic stale marker is a follow-up, not part of this change.

History: per edge, newest first, each version with its values, `assessed_by`, `assessed_at`, and for superseded versions `superseded_actor`, `superseded_at`, `supersede_reason`, and a field-level difference against the next version. Retired edges appear in history with a text label "Retired", never only a colour.

## 6. UI (S9 proxy-chain page, `app/web-next/app/projects/[id]/proxy-chain/page.tsx`)

Built within Onyx 3.0 (`docs/design-system/`, `design:lint`), shared components only; ux-designer-agent hands off before frontend implementation.

- **Link table** (`:249-266`): live rows as today, plus a manage column (analyst+ only) with two text buttons per row, "Revise" and "Retire", each with an `aria-label` naming the edge ("Revise link A → B").
- **Revise form**: the existing link form in an edit mode, pre-filled from the live row, endpoints shown read-only, a required "Reason for revision" field, submit labelled "Save revision". Uses the existing `runExclusive` guard and one idempotency key per form state. On `409 link_superseded` the page reloads, shows "This link was revised by someone else" and re-opens the form on the current version with the person's typed values kept for comparison.
- **Retire**: a confirmation with a required reason; no silent one-click retire.
- **History**: a per-row disclosure ("History (n)") using a native `<details>`/`<summary>` or a button with `aria-expanded`; versions in a nested table with a caption; superseded versions labelled "Superseded" / "Retired" in text; differences marked with text ("changed: elasticity 0.62 → 0.70"), not colour alone.
- **409 `duplicate_link` path** (`page.tsx:148-155`): the informational message gains a button "Revise the existing link" that opens the revise form on `details.existing_link_id`, pre-filled from the **typed** values (not the stored ones), so the person's intent carries over; the reason field gets focus.
- Locales: new keys in `locales/en.json` and `locales/ko.json` (Korean wording per the plain-language preference); the `duplicate_link` text loses "not supported yet".

## 7. Tests, Preview Verification, Accessibility

**Unit / route tests** (bun test, in-memory or temp-file SQLite only):

1. Repository: revise happy path (successor live, predecessor superseded with actor/reason/time, one audit row); retire; revise of a superseded row → `link_superseded` with `current_link_id`; revise of a retired row → `current_link_id` NULL; cross-project `linkId` → `link_not_found`; `edge_immutable`; `revision_unchanged`; reason required; failure mid-transaction leaves no audit row and no partial supersede.
2. Idempotency: revise replay → `200` same successor; different body same key → `422`; replay of a **create** whose row was later revised → `200` with the stored row (not `resource_gone`).
3. Schema: migration on a DB with live rows keeps them live; partial index allows many superseded rows per edge but one live; trigger blocks a value-column update and any update of a frozen row; rollback SQL succeeds with zero superseded rows and fails (named) with one.
4. Readers: fixture with a superseded and a live row on the same edge — topology layers it once, structure simulation runs (no repeated-pair raise), snapshot filler uses only the live HHI/grade, proxy-chain route lists one row, market-overview count is live.
5. Industry DELETE cascade with a supersede chain succeeds and removes the chain.
6. Route auth: viewer `403`, invisible project `404`, bearer without `write` refused, CSRF enforced.
7. Existing suites keep passing (`value-chain-link.test.ts`, `value-chain-links-idempotency-route.test.ts`, `migration-0204-value-chain-link-unique.test.ts`, topology, snapshot-filler).

**Preview Verification**: a throwaway server on a free port (never 7748 or 7749) with `CO_NEWBIZ_DB_PATH` pointing to a fresh temp file migrated from scratch, seeded through the API only; walk create → duplicate 409 → "Revise the existing link" → save → history shows two versions → retire → re-create the edge. Screenshots of each state. The dev DB and production are not opened or read.

**Accessibility** (WCAG 2.1 AA, `accessibility-audit` skill, axe on the preview): keyboard-only path through revise and retire; focus moves to the form on open and back to the row's button on close; status messages in `role="status"` (errors `role="alert"`); every icon-less text button has a visible label and edge-specific `aria-label`; no colour-only state (design-lint rule); history tables captioned.

## 8. Rollout

Ordered work, one PR each, merged in order (Sequential Branch Dependency Rule):

1. **PR A — schema + repository + readers** (data-architect review, dba migration review, backend-engineer): migration, trigger, repository revise/retire, live filters in all readers, tests 1–5. Readers and schema land together: the filters are harmless before any revision exists, and no revision can exist before the routes ship.
2. **PR B — routes** (backend-engineer, security-engineer review): two POST routes, `?history=1`, error codes, locales, OpenAPI/api-spec, test 6.
3. **PR C — UI** (ux-designer-agent handoff, frontend-engineer, design-system-agent): table actions, revise/retire forms, history, 409 path; Preview Verification and accessibility evidence.

Production: the migration is additive and the table is empty as of 2026-12-09; the dba re-runs a read-only row count and the 0204-index presence check with user approval before the release; production deploy needs separate user approval. Port 7749 is touched only by the release engineer under that approval.

## 9. Risks

- **R1 Rollback window closes after the first revision** (3.3). Mitigation: rollback plan recorded before deploy; backup taken by the deploy pipeline.
- **R2 A missed reader double-counts**. Mitigation: the table in 5 comes from a full `grep`; test 4 covers every reader; a repository helper `LIVE_LINK_PREDICATE` constant is used by all SQL so a future reader has one obvious thing to copy. Raw SQL in scripts or notebooks outside the repository is not covered.
- **R3 `direction` review outcome** changes the index and the revise rule (D4 note). Low cost while the table is empty; resolve before PR A merges.
- **R4 Stale results**: a revision does not recompute simulations or RAG snapshots; the analyst must re-run. Mitigated by the post-save note; automatic staleness is a follow-up.
- **R5 Trigger blocks a future legitimate correction** (typo in evidence). Intended: a correction is a revision with a reason.
- **R6 Industry DELETE hard-deletes link history** (E12, existing behaviour). Not changed here; flagged to PM as a separate governance question.

## 10. Market-overview relation map (item 5 of the brief)

`app/web-next/app/api/market-overview/value-chain-graph/route.ts` reads `proxy_link` (`:18-24`), not `value_chain_link`, so the supersede change does not reach it. Its Kahn loop counts in-degree on `to` (`:49`), which is correct. It tolerates cycles on purpose (`:41-44`): nodes left unresolved go to a last layer (`:70-71`); if every node is in a cycle, an arbitrary node seeds the frontier (`:53`), may be re-queued (`<= 0` at `:65`), and the `guard` bounds the loop to |N|+1 rounds (`:56-57`). Like the strict resolver before its fix, it assigns a provisional layer as soon as one predecessor is processed (`:63`), so a cycle member fed by an acyclic node shows that provisional layer instead of the last layer. That only affects where the SVG draws the node; no conclusion, count or grade is derived from these layers. Duplicate active `proxy_link` rows on one pair are counted and consumed symmetrically.

**Verdict: no code fix. Document only**: extend the comment at `:41-44` to say that layer numbers of cycle members are approximate drawing positions, and add one unit test fixing current behaviour (a fed cycle and an all-cycle graph both return every node with a layer, no throw). The only market-overview change in this design is the live count at `market-overview/route.ts:80` (5).

## 11. Decisions needing user approval

| # | Decision | Recommendation |
|---|---|---|
| D1 | Supersede pattern on `value_chain_link`: `superseded_by` self-reference, live = `superseded_by IS NULL`, partial live unique index replacing `ux_value_chain_link_edge` | Approve (ADR-0054/0056 pattern, completes ADR-0209 Decision 1) |
| D2 | Column set: `superseded_by`, `superseded_at`, `superseded_actor`, `supersede_reason`, `assessed_by` | Approve the full set. Minimal alternative: `superseded_by` + `superseded_at` only and read actor/reason from `audit_log` (it holds no reason, so "why" would be lost) |
| D3 | BEFORE UPDATE trigger making value columns immutable and superseded rows frozen | Approve |
| D4 | Routes `POST .../[linkId]/revisions` and `POST .../[linkId]/retire`; GET live by default with `?history=1`; no PUT, no DELETE | Approve. If the `direction` review adds it to the key, `direction` becomes immutable on revise |
| D5 | Full-replacement body, endpoints immutable, `reason` required, unchanged revision rejected (`422`) | Approve |
| D6 | Idempotency on both routes per ADR-0209 (operations `value_chain_link.revise` / `.retire`; hash includes `linkId` and reason) | Approve |
| D7 | Any analyst+ project member may revise or retire any live link (not only the original assessor) | Approve; actor recorded on both rows and in `audit_log` |
| D8 | Audit records actor/time/pair only; old and new values live in the immutable rows; `audit_log` schema unchanged | Approve (widening `audit_log` would reopen ADR-0012 scope for no added information) |
| D9 | All readers in 5 filter to live rows; past snapshots and simulation results are not recomputed; post-save note asks the analyst to re-run | Approve |
| D10 | No MCP tool for revise/retire in this change | Approve; a later MCP tool is a separate ADR-triggering change |
| D11 | Market-overview relation map: document only, no code fix; add one behaviour test | Approve |
| D12 | Rollout as three ordered PRs (schema+repository+readers, routes, UI), production deploy under separate approval | Approve |

## 12. Implementation notes (PR A, schema + repository + readers)

Recorded by data-architect on 2026-12-10. PR C (#1094) has merged and the status is `implemented`.

- **Migration number**: `0206_value_chain_link_supersede.sql` (`0205` was taken by the FX snapshot migration). DDL as 3.1-3.3; the partial index is written on one line so the generated Prisma projection reads `where: raw("superseded_by IS NULL")`, the 0013 precedent.
- **Trigger scope**: the immutable column set of 3.2 plus `id`. Lifecycle columns stay writable only while `superseded_at IS NULL`.
- **Rollback**: the `ROLLBACK-SQL` block starts with a named guard (`vcl_rollback_requires_no_superseded_rows`) that aborts when any row has `superseded_by` or `superseded_at` set, so the conditional rollback cannot run in the closed window by mistake. Dropping `assessed_by` loses the column values; the author of every link is still in `audit_log`.
- **Shared live predicate**: `db/lib/value-chain-link-live.ts` exports `LIVE_LINK_PREDICATE`, `liveLinkPredicate(alias)` and `loadLiveLinkEdges(db, projectId?)`, the one edge-loading query named in the pre-release check design. `loadLiveLinkEdges` treats every row as live on a database from before 0206, so the read-only pre-release check still runs on today's production schema.
- **Readers updated**: topology resolver, structure simulation input, RAG snapshot filler, the three proxy-chain route queries, the market-overview live count, repository `findEdge` / `listLinks` / create cycle query, the proxy-chain calibrate route (through `listLinks`, found in the full `grep`; not in table 5), and the pre-release check (duplicate, direction-duplicate, reverse-pair and cycle queries). The industry DELETE cascade is unchanged, with a regression test. A reader-inventory test fails when a new `FROM value_chain_link` statement lacks the predicate and is not on the explicit history allowlist.
- **Pre-release check**: post-deploy accepts either the 0204 index or the 0206 live index; the report gains `indexes.ux_value_chain_link_edge_live_present`.
- **Conservative choices**: revise also runs the cycle check over the live edges without the predecessor. Endpoints are immutable, so this can only fire on a project that already holds a cycle through the edge; there a revise is refused (`link_cycle`) and retire stays available. Revise validates `direction` against `upstream|downstream` before the insert so a bad value is a write rejection, not a raw CHECK error.
- **Not in PR A**: routes, error-code localization and OpenAPI (PR B); UI (PR C); an end-to-end structure simulation run (it spawns the Python engine; the reader change is the shared predicate, covered by the inventory test).

Browser verification of the UI on dev was completed on 2026-12-10: register, reason-required and unchanged-value guards, revise, history view, retire, 375px layout with in-card table scroll, dark theme, and focus moved to the panel heading on opening retire. The full tab order and Escape were not checked. Two small follow-ups were fixed in the same PR: the history heading used raw industry ids when no live links remained, and the 375px layout wrapped incorrectly.
