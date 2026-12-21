---
title: "Localization request workflow — explicit request controls across S1–S12, status feedback, batch requests and pre-gate translation readiness"
status: draft
lang: en
date: 2026-12-21
last_updated: 2026-12-21
owner: i18n-specialist; ux-designer-agent; frontend-engineer; backend-engineer
domain: technical/app
spec: 2026-12-21-localization-request-workflow-design
related: docs/designs/2026-12-21-od1-localization-budget-and-request-only-design.md, docs/designs/2026-12-19-multilingual-coverage-design.md, docs/designs/2026-12-16-llm-output-locale-design.md, docs/adr/0230-llm-output-locale.md, docs/adr/0236-multilingual-coverage-and-japanese-peer-locale.md, docs/adr/0237-localization-drain-single-scheduler-tick.md, docs/adr/0038-project-level-need-to-know-access-control-role-x-membership.md, docs/adr/0040-mnpi-handling-insider-list-access-logging-mcp-exposure-restr.md
---

# Localization request workflow — explicit request controls across S1–S12, status feedback, batch requests and pre-gate translation readiness

- **Status**: draft — implemented in the working tree (2026-12-21); flip the registry/header to implemented after PR evidence. Extends the request-only policy and policy guards of `docs/designs/2026-12-21-od1-localization-budget-and-request-only-design.md`; all five phases of this design are implemented: additive `_localization.request` metadata + status route / migration 0233, shared `LocalizationRequestControl` on `LocalizedContentStatus` and S1 `MarketReport`, `POST /api/localization/requests/batch` + `RequestAllTranslationsButton`, pre-gate `localization_readiness` on gate snapshots with `gate_decision.localization_ack` audit, and UI/catalog verification.
- **Owner direction (2026-12-21)**: translation of content generated during S1–S12 is not automatic; the responsible person requests it. The OD-1 implementation turned every active locale's `eagerLocalization` off and added the on-demand `POST /api/localization/requests` route, monthly budget caps and MNPI/membership guards, plus an S1 report request button. This design makes that model usable and consistent across every stage surface, adds visible request status and batch requests, and adds a pre-gate translation readiness check.

## Problem

1. **Per-stage request access is incomplete.** `LocalizedContentStatus` renders fallback, stale, machine-translated and legacy badges at 40+ call sites across S1–S12, but only S1 `MarketReport` has a request button. An analyst on S2–S12 sees a fallback badge with no way to request translation without manually calling the API or running backfill.
2. **The `_localization` read metadata does not identify the entity.** `LocalizationMetadata` in `app/web-next/lib/localization/read.ts` carries `requested`, `served`, `fallbacks`, `stale` and `provenance`, but not `entityType`/`entityId` or the paths still needing translation, so a shared status component cannot build a request.
3. **Request status is invisible.** `execution_job` already records `queued/running/succeeded/failed`, `error`, timestamps and `payload_json`, but the read path does not expose the latest request state. After clicking Request, a user has no confirmation and cannot distinguish queued, running, failed or budget-blocked work.
4. **Bulk work requires many calls or backfill.** Lists and gate packages contain multiple entities and locales; there is no batch request route or reusable server-side batch helper, and the per-user single-request rate limit (10/60 s) makes repeated one-off requests awkward.
5. **No pre-gate check or bulk request.** Gate briefs, gate snapshots and the IC package gather many artifacts, but nothing warns that gate-relevant narrative is missing en/ja rows before a gate decision or offers to request all of it. The owner agreed a pre-gate checklist and batch request capability are needed without silently translating or blocking source-based decisions.
6. **Role semantics are implicit.** The current rule (analyst+ write role and active project membership for real users) is enforced in the backend but not stated as a UI/permission design rule for who counts as the responsible person.

## Non-goals

- No automatic/eager translation on S1–S12 writes; no change to the request-only default.
- No change to translation prompts, validator, fallback chain or stored payload format.
- No human final review workflow for translations (wiki/manual review remains governed by the multilingual design §9.5); machine-translated rows remain proposal/draft-status in read metadata.
- No hard gate block in this design (advisory checklist and recorded acknowledgement; a future gate-integrity family is noted as an extension point).
- No content schema or `gate_decision` record schema change; the only schema addition is a read-performance index on `execution_job`.
- No automatic translation of MNPI-flagged content or any change to MNPI/membership policy.

## Verified current state (2026-12-21 working tree)

- `app/web-next/i18n/locales.json`: `ko`, `en`, `ja` are active and all three have `eagerLocalization: false`; `eagerLocalizationLocales` is `[]`. `enqueueEagerLocalizationJobs` remains a config-driven seam but enqueues zero jobs under the default registry.
- `app/web-next/lib/localization/enqueue.ts`: `enqueueLocalizationJob` enforces policy + budget and writes `requestedBy`, `projectId`, `opportunityId` into the job payload; `pendingLocalizationFields(db, entityType, entityId, targetLocale, fields?, config?)` returns paths still missing/stale (fresh matching rows and `human_edited` rows skipped).
- `app/web-next/lib/localization/{budget,scope}.ts`: monthly USD/token caps (`LocalizationBudgetExhaustedError`) and MNPI/active-membership policy (`LocalizationPolicyError` with `mnpi_refused` / `membership_required`) are enforced at enqueue, route, backfill and job execution. `POST /api/localization/requests` maps them to `429 localization_budget_exhausted`, `403 localization_mnpi_refused`, `403 localization_membership_required`.
- `app/web-next/app/api/localization/requests/route.ts`: single-entity POST; `requireBusinessActor(auth, "write")`; validates and enqueues/reuses one `localize_artifact` job; returns 202 or 200 `up_to_date`.
- `app/web-next/components/LocalizedContentStatus.tsx`: client badge component (`LocaleFallbackBadge`, legacy prose notice/rerun); no request control. `MarketReport.tsx` has a bespoke request button added by OD-1.
- `app/web-next/lib/localization/read.ts`: `LocalizationMetadata` = `{ requested, served, fallbacks, stale, provenance }`; `overlayLocalized` attaches it without entity identifiers. `storedTextLocalization()` and several S5–S12 builders construct metadata separately.
- `execution_job` columns: `id, kind, payload_json, resource_class, status, attempt, max_retry, timeout_sec, locked_by, locked_at, result_json, error, created_by, created_at, updated_at`; no index on localization payload entity/locale.
- Gate surfaces: `lib/gate-snapshot.ts` (`previewGateSnapshot`/`buildGateSnapshot` carry server-recomputed readiness fields), `lib/gate-write-checks.ts` (GO families ladder/rationale/validators/wacc/target), `lib/gate-brief.ts` gate manifests, `components/GateDecisionPanel.tsx` (GO warning dialog, HOLD/KILL recording). Gate decisions are recorded only by a person; admin accounts are blocked from business content (`lib/auth.ts`, ADR-0146).
- Role rule: `requireBusinessActor(ctx, "write")` accepts the analyst business role and rejects `viewer`; UI uses `canWriteBusiness(me?.role)` (`role === "analyst"`). `scope.ts` additionally requires active `project_member` for real users on project-scoped entities.

## Decisions

### 1. Who may request (the "responsible person" definition)

- **Project-scoped entity**: an authenticated real user with global business role `analyst` (the current write role) **and** an active `project_member` row (`revoked_at IS NULL`) on the entity's owning project. Project `lead` and `member` project roles both qualify; the global role check and membership check are both required.
- **Project-less entity** (S1 `market_sizing_version`, S2 opportunity/artifacts before project promotion): any authenticated `analyst` with business write access. Existing scoping resolution returning no project keeps this behavior.
- **Refused**: `viewer` (403 `role_required`), `admin` (403 `role_forbidden`, ADR-0146 admin business-content separation), non-members (403 `localization_membership_required`), revoked members, and MNPI-flagged project content (403 `localization_mnpi_refused`).
- **Not lead-only**: requesting translation is non-destructive content preparation (it never overwrites `human_edited` rows, never records a gate or decision, and respects budget/MNPI policy), so analyst project members may request for their own work. Restricting to project `lead` would block the analysts who generate S1–S12 narrative. Service/pipeline identities remain allowed only through the server/script paths, not by browser session.
- The client button is a mirror of server authorization: `canWriteBusiness(me?.role)` gates visibility; the route and policy helper are authoritative and are re-checked at execution.

### 2. Additive request metadata on `_localization`

Extend `LocalizationMetadata` in `app/web-next/lib/localization/read.ts` additively (existing consumers ignore unknown fields):

```ts
export interface LocalizationRequestMetadata {
  entityType: string;
  entityId: string;
  /** Requested (viewer/UI) locale this request targets. */
  locale: Locale;
  /** Paths still needing a current target row: fallbacks + stale paths, excluding human_edited rows. */
  fields: string[];
  /** Latest known job state for this entity + target locale. */
  state: "idle" | "queued" | "running" | "succeeded" | "failed";
  jobId: string | null;
  updatedAt: string | null;
  /** Sanitized machine error code/short code for failed jobs; never source or prompt text. */
  errorCode: string | null;
}
export interface LocalizationMetadata {
  requested: Locale;
  served: Record<string, Locale>;
  fallbacks: string[];
  stale: string[];
  provenance: Record<string, LocalizedProvenance>;
  /** Additive (this design): present when the source rows are tracked and
   *  machine translation is a valid action. Omitted for human_edited-only
   *  text where no localized_content source row exists. */
  request?: LocalizationRequestMetadata;
}
```

- `overlayLocalized` populates `entityType`, `entityId`, `locale = requested`, and `fields` computed from the current rows: `(fallbacks ∪ stale)` minus rows with `provenance === "human_edited"`; fields with no source row are not requestable (they surface as `source_missing` in gate readiness only).
- `fields` must be computed with the same skip rules as `pendingLocalizationFields` so a request never re-enqueues fresh or human-edited rows. Extract a shared pure helper (for example in `read.ts`) that both `localization/read.ts` and `localization/enqueue.ts` use, avoiding a `read → enqueue` import cycle.
- `state` / `jobId` / `updatedAt` / `errorCode` come from `localizationRequestState(db, entityType, entityId, locale)` in a new `lib/localization/status.ts`:
  - read the latest `execution_job` row of kind `localize_artifact` matching `payload_json.entityType/entityId` and target locale (aliases `targetLocale`/`target_locale`), ordered by `created_at DESC, id DESC LIMIT 1`;
  - no row → `idle`; `queued`/`running`/`succeeded`/`failed` map directly; `cancelled` maps to `failed` with `errorCode: "cancelled"`; `failed` uses a short sanitized code from `error` (or `job_failed`) and never returns prompt/source content;
  - read-only: no writes, no job status changes, no LLM calls.
- Overlay builders that cannot identify a manifest entity (for example `storedTextLocalization` on human-edited text or legacy-only payloads) omit `request`. `storedTextLocalization` may accept an optional passed-through `{ entityType, entityId }` when the surface is a manifest entity with source rows; otherwise no request control renders.
- Compatibility: additive JSON only; no stored payload change. Existing `_localization` shape tests keep passing; new tests assert exact additive keys.

### 3. Single-entity request control (shared across all stages)

Replace the bespoke S1 button with one shared client component, used by both a dedicated control and `LocalizedContentStatus`:

- New `components/LocalizationRequestControl.tsx` (client):
  - Input: `localization: LocalizationMetadata | null | undefined`; derives the request target from `localization.request`.
  - Visibility: `canWriteBusiness(me?.role)` from `useAuth()`; hidden when `request` absent or `fields.length === 0`; never shown for admin/viewer. The server still enforces policy.
  - States and labels (catalog keys under `common.localeFallback.*`, added to ko/en/ja):
    - `idle` → button `Request translation` (for stale-only also `Retranslate outdated` or one button label with progress text; keep one primary label to limit catalog surface).
    - `queued`/`running` → disabled button with `Translation requested — queued` / `Translation in progress` and `aria-live="polite"` status text.
    - `failed` → `Retry translation` button (new request allowed because failed jobs are not active jobs).
    - request in-flight (client state) → disabled `Requesting…`.
  - On click: `POST /api/localization/requests` with `{ entity_type: localization.request.entityType, entity_id: localization.request.entityId, locale: localization.request.locale, fields: localization.request.fields }`. On 202 set local state `queued` and begin status polling; on 200 `up_to_date` refresh data; on 403/409/429 map error `code` to localized message (new error catalog keys already added by OD-1; add `common.localeFallback.requestFailed` generic fallback).
  - Polling: call `GET /api/localization/requests/status` for the same entity+locale while `queued`/`running`; interval 4 s, only while `document.visibilityState === "visible"`, stop at `succeeded`/`failed` or after 5 minutes (then show `Refresh to check status`). On `succeeded`, call `router.refresh()` so the server overlay picks up the new rows; on `failed`, show retry and sanitized error.
  - Accessibility: button text + `aria-live` status; not color-only (WCAG 2.1 AA); respects disabled focus behavior; no layout shift in badge row. Status chips reuse existing semantic status classes and localized labels.
- Wire into `LocalizedContentStatus` (and direct surfaces such as `MarketReport`, `CommitteeLocaleStatus` where it renders localization metadata) without requiring every caller to pass new props: the control reads `_localization.request` from the metadata already passed. `LocalizedContentStatus` keeps rendering the badge/legacy notice and adds the control alongside when present.
- Remove the S1 `MarketReport` bespoke `requestLocalization` state/handler in favor of the shared control (or keep the same `LocalizationRequestControl` on that surface). The explicit button behavior remains: no render-time POST. Update `tests/unit/locale-fallback-badge-ui.test.ts` accordingly.
- S2–S12 coverage: every surface using `LocalizedContentStatus` gets the control automatically once `overlayLocalized`/manifest overlay helpers populate `_localization.request`; list surfaces remain per-entity requestable. Surfaces that use custom metadata builders must populate `request` via a shared helper or omit it where no requestable manifest entity exists.

### 4. New read-only status route and index

- **`GET /api/localization/requests/status`** — `entity_type`, `entity_id`, `locale` query (same aliases as the POST body where practical).
  - Auth: `authenticate` → `requireBusinessActor(ctx, "read")` (admin blocked; viewer may read status metadata just as they can read the badge) → policy check `localizationPolicyCheck` (same real-user membership + MNPI refusal semantics; return 403 with the same codes or 404 if entity not visible — use the existing envelope convention; no source text returned).
  - Response 200 `{ entityType, entityId, locale, state, jobId, updatedAt, errorCode, pendingFields }` where `pendingFields` is the count from the current rows or 0 if none.
  - Read-only and no audit write for normal reads; rate limit not required beyond existing global API protections (polling is client-limited).
- **Migration `0233_localization_request_index.sql`** (next free number; `@reversible` with `DROP INDEX` rollback):
  - Add a partial expression index on `execution_job` for the status/active-job lookup:
    ```sql
    CREATE INDEX IF NOT EXISTS idx_execution_job_localize_entity
      ON execution_job (
        json_extract(payload_json, '$.entityType'),
        json_extract(payload_json, '$.entityId'),
        COALESCE(json_extract(payload_json, '$.targetLocale'), json_extract(payload_json, '$.target_locale')),
        created_at DESC,
        id DESC
      )
      WHERE kind = 'localize_artifact';
    ```
  - This supports `localizationRequestState` and `findActiveLocalizationJob` without scanning unrelated jobs; if the build's SQLite rejects the expression index, the fallback is a dedicated narrow `localization_request_state` read model, but SQLite expression/partial indexes are supported in the project's Bun SQLite runtime. No data backfill is needed; index creation is metadata-only.
  - `localizationRequestState` is queried only when `fallbacks`/`stale` are non-empty (or when the status route is called), keeping fresh read paths query-light. List routes can batch in a later optimization if needed; the index keeps per-overlay lookups bounded.

### 5. Batch request API and server helper

- **Server helper** `requestLocalizationBatch(db, actor, items, opts?)` in a new `lib/localization/request-batch.ts`:
  - Reuses `resolveLocalizationScope`/`localizationPolicyCheck`/`localizationBudgetStatus`/`enqueueLocalizationJob`/`pendingLocalizationFields`; no duplicate policy logic.
  - Input items: `{ entityType, entityId, locale, fields? }`; validation matches the single POST route (manifest entity, registry locale, fields shape, max 200 fields per item).
  - Max items per request: **50** (constant exported; also used to size UI batches). Duplicate `(entityType, entityId, locale)` items are coalesced with union of fields; fields omitted means all pending fields.
  - Order of checks: (a) structural validation of all items → 400 `invalid_request`/`invalid_entity_type`/`invalid_locale`/`invalid_fields` with offending item index; (b) policy check for every item → 403 `localization_mnpi_refused` or `localization_membership_required` with item index, **no job enqueued for any item** (fail closed); (c) monthly budget check once → 429 `localization_budget_exhausted` (same details as single route), **no job enqueued**; (d) for each item, look up current source rows/pending fields; items with no source rows or no pending fields are reported as `skipped`/`up_to_date` rather than failing the batch; (e) enqueue/reuse jobs inside one DB transaction so a mid-batch failure rolls back all new jobs; existing active jobs are reused.
  - Returns per-item result `{ entityType, entityId, locale, status: "queued" | "running" | "up_to_date" | "reused" | "skipped", jobId: string | null, pendingFields: number, code?: string }` and totals.
  - Audit: one `audit_log` row per batch when any new job is queued, action `localization.request.batch`, actor, target summary `items=N;queued=Q;reused=R;up_to_date=U;skipped=S;locales=en,ja` (no source text); single-request route keeps `localization.request` per new job. If all items are reused/up_to_date, no new audit (matching single-route reuse behavior).
- **`POST /api/localization/requests/batch`**:
  - Body `{ items: [...] }`; auth/role/rate-limit mirrors single route. Rate limit: reuse per-user sliding window with a batch cost equal to item count or a separate higher window (for example max 200 items per 60 s) to prevent abuse while allowing gate batches of up to 50; counts in-memory per user like `checkLocalizationRequestRateLimit`. Return 202 if any job queued/reused, 200 otherwise.
  - Errors: 400 invalid body/items; 403 policy; 429 `localization_budget_exhausted` or `rate_limited`; never writes rows synchronously; never calls the LLM.
  - Single route can delegate to the same helper with a one-item list or keep its existing path; behavior and response envelope of the single route remain backward-compatible.
- **UI batch control** `RequestAllTranslationsButton` (client):
  - Used on stage list/section headers (for example S1 versions list, S2 opportunity list? start with surfaces that already show multiple `LocalizedContentStatus`, and gate readiness panel) and takes `items` computed from the page data's `_localization.request` entries (only fields non-empty and policy-eligible). Targets are chunked by `MAX_BATCH_ITEMS` (50) with the returned totals aggregated, so a gate package with more than 50 target/locale pairs still works; chunks remain under the 200-item/60 s batch rate limit.
  - Shows `Request missing translations (N)` with count of targets, disables while in flight; on 202 shows `Queued Q · Reused R · Up to date U` and calls `router.refresh()` after jobs complete or on next poll/refresh. On 403/429 shows the localized error code message. No auto request on render.
  - For lists, one batch call avoids 40+ individual POSTs; items with no `request` metadata are ignored.

### 6. Pre-gate translation readiness checklist

- **Goal**: before a gate decision, show which gate-relevant stored artifacts lack current translations in active peer locales and let the recorder request them in one batch; never silently translate and never block a source-based decision by default.
- **Target enumeration** `lib/localization/gate-readiness.ts`:
  - `listGateLocalizationTargets(db, entityType, entityId, gate)` resolves manifest-backed artifacts in the gate's scope from the same relationships the gate package already uses; derive the entity-type scope from the gate manifest / IC package assembly rather than duplicating stage SQL. Concretely: for opportunity gates (`screening`, `pre_fs`, `target_screening`) enumerate the opportunity and its manifest artifacts (`opportunity`, `opportunity_factors`, `opportunity_sketch_version`, `synergy_version`, `route_decision`, `greenfield_assessment`, `brownfield_target`, `entry_market`/`entry_market_step`, `synergy_linkage_item`, `opportunity_target_universe`, `opportunity_deal_shape_evaluation`, `brownfield_eval_draft_version`); for project gates (`fs`, `dd`, `entity_ic`, `group_ic`) enumerate the project/source opportunity, adopted business case artifacts (`business_case_model`, `business_case_line`, `valuation_simulation`, `target_costing_analysis`, `wacc_component`), DD artifacts (`dd_finding`, `risk_assessment_ledger`, `project_checklist_item_custom`, `project_checklist_item_state`, `financing_sources_uses`, `incentive`, `site`, `permit`, `certification`), and committee minutes where present. Only rows with current source `localized_content` rows are requestable; entities with manifest fields but no source rows are reported as `source_missing` (not requestable until source backfill).
  - Target locales: for each entity, every active locale in the registry other than the entity's source locale (today `en` and `ja` for Korean-source entities; `ko`/`ja` for English-source entities). `pendingLocalizationFields(db, entityType, entityId, locale, null, config)` determines missing/stale count and fields; `human_edited` rows are excluded (never overwritten).
- **Readiness shape** (additive `localization_readiness` on `previewGateSnapshot`/snapshot response and gate-decision route context; no stored snapshot schema break):
  ```ts
  {
    mode: "advisory",
    checked_at: string,
    totals: { entities: number; source_missing: number; missing_fields: number; queued: number; running: number; failed: number },
    locales: Array<{ locale: Locale; missing_entities: number; missing_fields: number; queued: number; running: number; failed: number }>,
    items: Array<{
      entityType: string;
      entityId: string;
      label: string; // localized catalog label + id (no source text)
      locale: Locale;
      pendingFields: number;
      state: "idle" | "queued" | "running" | "failed" | "succeeded" | "source_missing";
      jobId: string | null;
    }>
  }
  ```
  Items are derived only from manifest/ID metadata; no narrative content is included. The existing `GET /api/projects/:id/gate-snapshot` and `GET /api/opportunities/:id/gate-snapshot` remain read-only; add the block to the snapshot builder response (preview builder rollback transaction unchanged). Gate brief POST can include the same block or the UI can read snapshot; prefer including on snapshot only to avoid duplicating work in brief generation.
- **UI**: `GateDecisionPanel` shows a `Translation readiness` checklist card near the decision controls/snapshot area:
  - summary line per locale (`English: 3 artifacts / 14 fields missing; Japanese: …`), expandable item list, state chips (`missing`, `queued`, `running`, `failed`, `source missing`); no badges that imply gate pass/fail (advisory styling, not RAG color).
  - `Request missing translations` button uses the batch route with items computed from `items` where `state === "idle"`/`"failed"` and `pendingFields > 0`; on success updates to queued and refreshes snapshot.
  - When a decision is recorded (`GO`, `HOLD` or `KILL`) while missing/untracked items remain, show a non-blocking confirmation warning (`N translations are still missing; recording will proceed with source-locale text where needed.`) with the existing confirm dialog: the dialog body carries the missing-translation warning, Cancel returns to the panel where Request missing translations is available, and Record proceeds (the button label stays Record). The gate route remains authoritative: after the decision commits it recomputes readiness and, when missing, appends audit action `gate_decision.localization_ack` targeting `<entityType>:<id>#gate:<gate>#decision:<decision>#locales:<locales>#missing_fields:<n>#source_missing:<n>` with counts and locale list (no content); the advisory audit is wrapped so an audit failure is logged and never turns a recorded decision into a 500. Readiness is suppressed (`excluded_reason: "mnpi"`) for MNPI-flagged scopes because external translation is refused there. HOLD/KILL never blocked; GO never blocked by this advisory.
  - Future enforcement (not in this design's implementation scope): a gate-integrity family `localization` could be registered through `applyFamily` / `gateIntegrityMode` like existing families (off by default, shadow/enforce via existing config). Document the extension point; do not enable it now.
- **No false gate signal**: source-locale text remains the record; decision surfaces already show original-view toggles. The checklist records missing translation as an operational readiness signal, not a gate criterion or Kill Criterion.

### 7. Error handling, i18n and audit additions

- `app/web-next/locales/{ko,en,ja}.json`:
  - `common.localeFallback.*` new keys: `requestTranslation` (already added by OD-1), `requestingTranslation`, `translationQueued`, `translationInProgress`, `translationFailed`, `retryTranslation`, `requestAllTranslations`, `requestMissingTranslations`, `translationSourceMissing`, `translationReadiness`, `translationReadinessSummary`, `translationMissingCount`, `recordAnyway`, `refreshToCheckStatus`; all three locale catalogs keep full key-tree/ICU parity.
  - S2–S12 UI labels reuse `common.localeFallback.requestTranslation`; no inline prose (prompt-literal and locale lint gates remain clean).
- `errors.codes.*`: reuse OD-1's `localization_budget_exhausted`, `localization_mnpi_refused`, `localization_membership_required`, `localization_source_missing`, `invalid_entity_type`, `invalid_locale`, `invalid_fields`; add `localization_batch_too_large` if the 50-item limit is exceeded (or use `invalid_request` with details; prefer explicit code).
- Audit actions: existing `localization.request` (single new job), new `localization.request.batch` (queued count), new `gate_decision.localization_ack` (advisory acknowledgement when a gate decision is recorded with missing translations). Audit targets contain only IDs/counts/locales, never source/prompt text; no prompt/completion content is logged (ADR-0155).
- No new external data is sent anywhere by status/readiness queries; only actual `localize_artifact` execution calls the provider, under existing budget/MNPI/membership guards.

### 8. Role and visibility enforcement summary

| Path | Auth requirement | Additional guard |
|---|---|---|
| `POST /api/localization/requests` | analyst (business write) | policy + budget + rate limit; single existing behavior |
| `POST /api/localization/requests/batch` | analyst (business write) | same per-item policy; whole-batch 403/429 fail-closed; rate limit by items |
| `GET /api/localization/requests/status` | business read (viewer/analyst; admin blocked) | same entity visibility/policy; returns metadata only, no content |
| `GET .../gate-snapshot`, `gate-brief` | existing gate read auth | additive readiness block; no new write/auth |
| Gate decision routes | existing recruiter/analyst+ gate permission | advisory readiness computed; `gate_decision.localization_ack` audit; never blocks |
| Job execution (`runLocalizeArtifact`) | worker | existing re-check of MNPI/membership; budget checked before claim |

## Testing and acceptance

- **Unit/server**:
  - `localizationRequestState`: `idle` (no job), `queued`, `running`, `succeeded`, `failed`/`cancelled` with sanitized error code; ignores other kinds/entities/locales; index migration/rollback.
  - Overlay metadata: `request` present with correct entityType/entityId/locale/fields; `fields` excludes fresh and `human_edited` paths; `storedTextLocalization`/human-only surfaces omit `request`; additive JSON compatibility tests for existing `_localization` assertions.
  - Batch helper/route: validation 400 item index; policy 403 aborts with zero jobs; budget 429 aborts with zero jobs; per-item `up_to_date`/`source_missing`/reuse; transaction rollback on mid-batch failure; max 50 items; duplicate coalescing; one audit `localization.request.batch` with no text; rate limit.
  - Status route: auth (admin 403, viewer allowed read, unauthenticated 401), policy/membership/MNPI denial, no content fields, side-effect free (job/audit row counts unchanged).
  - Gate readiness: target enumeration per gate, missing/stale counts, queued/running/failed states, source_missing separation, all active non-source locales, no source text in response; gate decision audit `gate_decision.localization_ack` on GO/HOLD/KILL with missing translations; decisions still succeed (advisory non-blocking).
  - UI component tests (`renderToStaticMarkup` or existing UI test harness): request button rendered for analyst with request metadata and absent for viewer/admin/no-request; queued/running disabled status; failed shows Retry; 429/403 error state; request emits one POST with fields; no render-time POST; polling stops on success/failure/hidden tab; batch button emits one POST and disables; gate panel shows advisory readiness and asks confirmation but does not block; `MarketReport` uses shared control.
  - Route write suites continue to assert zero automatic `localize_artifact` jobs on S1–S12 source writes (request-only invariant).
- **Catalog/lint**: `lint:i18n`, catalog parity for new keys, locale format/union/prompt-literal lint, `validate-md-language.ts`, `audit.ts --spec-evidence-enforce`, `typecheck`, `typecheck:web`.
- **E2E/manual**: S1/S9/S11 fallback -> request button -> queued -> translation appears after refresh; failed job -> retry; batch request from a list/gate panel; no automatic translation on stage write; viewer/admin no request control; MNPI/membership refusal displays localized error.
- **Acceptance criteria**:
  1. Every S1–S12 surface that shows a fallback/stale badge for a requestable manifest entity shows a request action to an authorized analyst, and never performs an automatic POST on render.
  2. Requested work has visible state (queued/running/failed/succeeded) and failure retry; status reads are side-effect free.
  3. A single batch request can queue multiple entities/locales (up to 50 items) under the same policy/budget/rate rules as single requests.
  4. Gate snapshot/decision panel shows an advisory translation readiness checklist for gate-relevant artifacts, offers batch request, and records an acknowledgement audit when a decision proceeds with missing translations without blocking.
  5. Role/MNPI/membership/budget guards are enforced at every path; no new migration beyond the read index (0233); no schema content change.

## Phased delivery

1. **Foundation**: `request` metadata in overlay/read helpers, `localizationRequestState` + migration 0233, status route, request metadata tests.
2. **Per-surface control**: `LocalizationRequestControl` integrated into `LocalizedContentStatus`, S1 `MarketReport` migration, catalog keys, UI tests across representative S1/S2/S6/S9/S11 surfaces.
3. **Batch**: `request-batch.ts` helper, `POST /api/localization/requests/batch` route, batch UI button on lists/gate panel, audit/rate-limit tests.
4. **Gate readiness**: `gate-readiness.ts` target resolution and snapshot integration, `GateDecisionPanel` checklist/confirmation, `gate_decision.localization_ack` audit, tests for gate decision routes.
5. **Verification/docs**: full test/lint/typecheck/audit, acceptance report/context/API spec/OpenAPI update (new status/batch routes, additive snapshot readiness), changelog and memory log.

## Open items / notes for reviewer

- **Hard-block policy**: default is advisory-only. If the owner later wants to block GO when gate translations are missing, add a gate-integrity family `localization` (off/shadow/enforce per existing `applyFamily` pattern) rather than ad-hoc route logic; it is intentionally not enabled here.
- **Rate limit calibration**: proposed separate batch limit of 200 items/60 s per user with 50 items/request; confirm against expected gate package sizes during implementation.
- **Status polling freshness**: 4 s poll interval and 5 minute cap are proposals; tests use fake timers; status is also always fresh on page reload via `_localization.request`. The status response carries `budgetExhausted` and the control shows the localized budget-stop message while a job stays queued; failed jobs map known `errorCode` values through the errors catalog.
- **Gate artifact scope**: the exact per-gate entity list should be generated from existing gate manifest/IC package relationship queries during implementation; the design fixes the manifest entity families and excludes human-edited/non-tabular text that is never machine-translated.
- **Design gate**: this is a draft design record; implementation starts after owner/architect review and Row 0 approval.
