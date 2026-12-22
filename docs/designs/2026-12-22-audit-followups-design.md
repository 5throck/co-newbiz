---
lang: en
date: 2026-12-22
status: implemented
owner: security-engineer
spec: 2026-12-22-audit-followups-design
---

# Audit Follow-Ups — Repository Origin IP Propagation, Route-Local Refusal Auditing, Sanitization Hardening, Tamper-Evident Audit Log and Admin Audit UI

This design covers the documented follow-up work after the completed auth-audit remediation
(`docs/designs/2026-12-21-auth-audit-findings-remediation-design.md`, status `implemented`). It
does not reopen that row: the central ten gate refusals, login origin context, additive origin
columns from migration `0234`, trusted `resolveClientIdentity` resolver and admin audit-log API
origin fields are the current baseline. This Row 0 document adds no application code, tests,
existing design/spec documents or memory entries.

The five workstreams below are independent in delivery order but share two foundations: the
trusted request identity from `app/web-next/lib/auth.ts` (`AuthRequestContext.ip`, built from
`resolveClientIdentity(request)`) and the append-only `audit_log` writer
(`db/lib/access-control.ts` `appendAudit`).

## Scope overview

| # | Workstream | Primary files (current paths) | Acceptance summary |
|---|---|---|---|
| 1 | Repository-layer `data_access_log.ip` propagation | `db/repositories/*.repository.ts`, `app/web-next/lib/project-visibility.ts`, `app/web-next/lib/pipeline.ts`, `app/web-next/lib/greenfield-execution.ts`, `app/web-next/lib/training/engine.ts`, route handlers listed in §1.3 | Every request-origin write reachable from a Route Handler stores the trusted normalized IP; CLI/library calls stay NULL; no signature breaks existing callers |
| 2 | Route-local inline authorization refusal auditing | `app/web-next/lib/auth-refusal-audit.ts`, `app/web-next/lib/auth.ts`, shared helpers and route handlers listed in §2.2 | Route-local role/session/human/insider/grant/agent refusals write one bounded `auth_denied.<code>` row through the existing dedupe map; envelopes and status codes are byte-for-byte unchanged |
| 3 | Small hardening from the Row 2 security review | `db/lib/access-control.ts`, `app/web-next/lib/auth.ts`, `app/web-next/lib/auth-refusal-audit.ts` | C1 and bidi controls are stripped; malformed/empty session cookies record `invalid_session`; invalid-bearer classifier is skipped when the refusal is already throttled and remains fail-safe |
| 4 | Tamper-evident `audit_log` | new `db/migrations/0235_audit_log_chain.sql`, new `db/lib/audit-chain.ts`, `db/lib/access-control.ts`, new `scripts/co-newbiz/verify-audit-chain.ts`, new `docs/adr/0240-audit-log-tamper-evidence.md` | Nullable chain columns + singleton head table, no legacy rewrite, serialized append under SQLite concurrency/transactions, optional env HMAC, read-only verification script |
| 5 | Admin audit UI display of new audit columns | `app/web-next/components/admin/console/AuditSection.tsx`, `useAdminData.ts`, `app/web-next/lib/api.ts` (type already carries fields), `app/web-next/locales/{ko,en,ja}.json` | Accessible expandable row detail for `ip`, `user_agent`, `route`, `detail`, `attempted_user_id`; no layout breakpoint regression; WCAG 2.1 AA and ADR-0070 preview evidence requirements recorded |

## 1. Repository-layer `data_access_log.ip` propagation

### 1.1 Mechanism

Use one optional, additive field name on repository-facing input/options objects:

```ts
ip?: string | null; // trusted normalized client IP from resolveClientIdentity(request).ip
```

- A Route Handler that has the `Request` passes `resolveClientIdentity(request).ip` (equivalently
  `ctx.requestContext?.ip ?? null` where only `AuthContext` is in scope and `authenticate` built
  the context). No route reads `X-Forwarded-For` / `X-Real-IP`, and no repository parses headers.
- A repository writer forwards `ip: input.ip ?? null` (or `opts.ip ?? null`) to the existing
  `logDataAccess(db, { ..., ip })` call. `logDataAccess` and the `data_access_log` schema stay
  unchanged; absent/undefined `ip` stores NULL.
- CLI, library, test and background callers keep compiling because the field is optional; they
  omit it and continue to write NULL. No existing test call shape breaks.
- These signature changes are the minimum needed by the real call paths verified on 2026-12-22.
  Functions without an application request caller do not gain an unused `ip` field (listed in
  §1.4).

### 1.2 What changes and what remains NULL (all 19 repository sites + 2 non-repository sites)

Current line references are from the clean branch `pr/20261222-audit-followups` (based on
`origin/main` `ac95e94c`).

| Repository site (file:line) | Logger function | Request-reachable path | Change |
|---|---|---|---|
| `db/repositories/venture-scorecard.repository.ts:313` | `recordVentureScorecardCycle` | `POST /api/projects/[id]/post-management/scorecard` → `recordGreenfieldScorecardFromRequest` → `recordGreenfieldScorecardCycle` → `recordVentureScorecardCycle` | Add `ip?: string \| null` to `RecordVentureScorecardInput`; add `ip?: string \| null` to `recordGreenfieldScorecardFromRequest` input and pass it through `recordGreenfieldScorecardCycle` (its input is `Omit<RecordVentureScorecardInput,…>`, so it inherits the field); route passes `resolveClientIdentity(request).ip`; logger passes `ip: input.ip ?? null` |
| `db/repositories/venture-scorecard.repository.ts:362` | `getVentureScorecard` | No Route Handler caller (tests only) | Remains NULL; signature unchanged |
| `db/repositories/compliance.repository.ts:117` | `persistCompletenessRecord` | No application Route Handler caller (repository/tests only) | Remains NULL; signature unchanged |
| `db/repositories/compliance.repository.ts:274` | `recordNotApplicable` | No application Route Handler caller (tests only) | Remains NULL; signature unchanged |
| `db/repositories/kill-criteria.repository.ts:145` | `recordKillCriteriaEvaluation` | Route handlers reach `lib/gate-snapshot.ts` via `previewGateSnapshot` / `buildGateSnapshot` → `evaluateProjectKill` → `recordKillCriteriaEvaluation` | Add `ip?: string \| null` to `RecordKillCriteriaInput`; add `ip?: string \| null` to `BuildOptions` (`lib/gate-snapshot.ts`) and pass it in `evaluateProjectKill`; route/lib callers listed in §1.3 pass it |
| `db/repositories/kill-criteria.repository.ts:271` | `getRecordedEvaluation` | No application caller (tests only) | Remains NULL; signature unchanged |
| `db/repositories/deal-structure-hypothesis.repository.ts:205` | `hypothesize` | `POST /api/projects/[id]/deal-structure` action `hypothesize` | Add `ip?: string \| null` to `HypothesizeInput`; route passes; logger forwards |
| `db/repositories/deal-structure-hypothesis.repository.ts:270` | `completeFourAxisReview` | `POST /api/projects/[id]/deal-structure` action `complete_four_axis` | Add `ip?: string \| null` to `CompleteFourAxisReviewInput`; route passes; logger forwards |
| `db/repositories/dimension-input.repository.ts:326` | `assert` | `POST /api/projects/[id]/dimension-inputs` | Add `ip?: string \| null` to `AssertInput`; route passes; logger forwards |
| `db/repositories/dimension-input.repository.ts:382` | `review` | `POST /api/projects/[id]/dimension-inputs/[rowId]/review` | Add `ip?: string \| null` to `ReviewInput`; route passes; logger forwards |
| `db/repositories/dimension-input.repository.ts:428` | `assertWithSinglePersonConfirmation` | `POST /api/projects/[id]/greenfield-scope` action `confirm_site_required` → `lib/greenfield-subtrack.ts` `confirmSiteRequired` → `assertWithSinglePersonConfirmation` | Inherits `AssertInput.ip`; add `ip?: string \| null` to `confirmSiteRequired` input and pass `ip: input.ip ?? null`; route passes |
| `db/repositories/project.repository.ts:482` (`logMnpiReads`) | MNPI read logging inside `listVisibleProjects` / `getProjectIfVisible` | Every route using `lib/project-visibility.ts` `visibleProject` / `listVisibleProjectsFor` | Add `ip?: string \| null` to `VisibilityOptions`; `logMnpiReads` passes `ip: opts.ip ?? null` to `logDataAccess` (the adjacent `mnpi_scope_override` audit row is unchanged); `visibleProject` and `listVisibleProjectsFor` copy `ip: ctx.requestContext?.ip ?? null` into `VisibilityOptions`. Direct repository/library callers omitting `ip` remain NULL |
| `db/repositories/site-announcement.repository.ts:123` | `recordSiteAnnouncement` | `POST /api/projects/[id]/site-announcement` | Add `ip?: string \| null` to `RecordSiteAnnouncementInput`; route passes; logger forwards |
| `db/repositories/classification.repository.ts:218` | `classify` | No application Route Handler caller (tests only) | Remains NULL; signature unchanged |
| `db/repositories/classification.repository.ts:292` | `supersede` | No application Route Handler caller (tests/other repositories only) | Remains NULL; signature unchanged |
| `db/repositories/project-industry.repository.ts:145` | `bindIndustry` | `POST /api/projects/[id]/industries` | Add `ip?: string \| null` to `BindIndustryInput`; route passes; logger forwards |
| `db/repositories/project-industry.repository.ts:191` | `retireIndustry` | `DELETE /api/projects/[id]/industries` | Add `ip?: string \| null` to `RetireIndustryInput`; route passes; logger forwards |
| `db/repositories/financing-plan.repository.ts:130` | `addFinancingEntry` | `POST /api/projects/[id]/deal-structure` action `add_financing_entry` | Add `ip?: string \| null` to `AddFinancingEntryInput`; route passes; logger forwards |
| `db/repositories/financing-plan.repository.ts:157` | `removeFinancingEntry` | `POST /api/projects/[id]/deal-structure` action `remove_financing_entry` | Signature becomes `removeFinancingEntry(projectId, entryId, removedBy, db = getDb(), ip?: string \| null)` (additive trailing optional parameter); route passes `resolveClientIdentity(request).ip`; logger forwards. Existing 4-argument callers/tests are unchanged |
| `app/web-next/lib/pipeline.ts:340` | `promoteOpportunity` call inside automatic promotion rule | Route `POST /api/opportunities/[id]/pipeline/start` → `advancePipeline(run.id, opts)`; CLI `watch-run.ts` calls `resumePausedPipelines({})` | Add optional `ip?: string \| null` to `advancePipeline` opts, `resumePausedPipelines` opts and `RuleCtx`; populate `RuleCtx.ip = opts.ip ?? null`; promotion rule passes `ip` into `promoteOpportunity`. Pipeline start route passes `resolveClientIdentity(request).ip`; CLI/watch-run omits it → NULL |
| `app/web-next/lib/training/accounts.ts:265` | `grantProjectMembership` inside `ensurePlannedAccess` | Route `POST /api/admin/training/apply` and `POST /api/admin/training/reset` → `applyTrainingScenario` / `resetTrainingScenario` → `applyInTransaction` → `ensurePlannedAccess` | Add optional `ip?: string \| null` to `ApplyTrainingScenarioOptions`, `ResetTrainingScenarioOptions`, `ApplyInternalArgs` and `ensurePlannedAccess` opts; pass `ip` into `grantProjectMembership`; both routes pass `resolveClientIdentity(request).ip`; `manual-capture.ts` CLI omits it → NULL |

The six repository writers that remain NULL (`getVentureScorecard`,
`persistCompletenessRecord`, `recordNotApplicable`, `getRecordedEvaluation`, `classify`,
`supersede`) genuinely have no Route Handler or `Request` in their call graph; adding unused
parameters would expand API surface without changing stored rows. Their `logDataAccess` calls
stay as they are until a request-reachable caller exists.

### 1.3 Route/helper call-site changes for the reachable paths

- `/api/projects/[id]/post-management/scorecard/route.ts`: pass `ip: resolveClientIdentity(request).ip`
  into `recordGreenfieldScorecardFromRequest`; add the import.
- `/api/projects/[id]/deal-structure/route.ts`: pass the trusted IP into `hypothesize`,
  `completeFourAxisReview`, `addFinancingEntry` and (as the fifth argument)
  `removeFinancingEntry`.
- `/api/projects/[id]/dimension-inputs/route.ts` (`assert`) and
  `/api/projects/[id]/dimension-inputs/[rowId]/review/route.ts` (`review`): pass the trusted IP.
- `/api/projects/[id]/greenfield-scope/route.ts`: pass `ip` into `confirmSiteRequired`.
- `/api/projects/[id]/site-announcement/route.ts` and
  `/api/projects/[id]/industries/route.ts` (POST and DELETE): pass the trusted IP.
- Gate snapshot chain:
  - `app/web-next/app/api/opportunities/[id]/gate-snapshot/route.ts`,
    `app/web-next/app/api/projects/[id]/gate-snapshot/route.ts`,
    `app/web-next/app/api/projects/[id]/ic-package/route.ts`: pass `ip` into `previewGateSnapshot`.
  - `app/web-next/app/api/proposals/[id]/confirm/route.ts` `gateSnapshotContext(ctx, p)`:
    pass `ip: ctx.requestContext?.ip ?? null` into `previewGateSnapshot` (the helper receives
    `AuthContext`, not `Request`).
  - `app/web-next/lib/gate-brief-integrity.ts` `briefKillEvaluation(db, input)`: add optional
    `input.ip`; pass into `buildGateSnapshot`; callers
    `app/web-next/app/api/opportunities/[id]/gate-brief/route.ts` and
    `app/web-next/app/api/projects/[id]/gate-brief/route.ts` pass the trusted IP.
  - `app/web-next/lib/gate-decision-contract.ts`: add optional `ip` to `runDecisionContract`
    input and `DecisionRecordInput`; `recordGateDecisionRow` forwards it; callers
    `app/web-next/app/api/opportunities/[id]/gate-decisions/route.ts` and
    `app/web-next/app/api/projects/[id]/gate-decisions/route.ts` pass the trusted IP.
- `app/web-next/lib/project-visibility.ts`: `visibleProject` and `listVisibleProjectsFor` pass
  `ip: ctx.requestContext?.ip ?? null`; all route callers are populated without touching each
  handler. Synthetic `AuthContext` test literals without `requestContext` store NULL.
- `app/web-next/app/api/opportunities/[id]/pipeline/start/route.ts`: pass
  `ip: resolveClientIdentity(request).ip` into `advancePipeline`; `scripts/co-newbiz/watch-run.ts`
  and any CLI `resumePausedPipelines({})` caller stay NULL.
- `app/web-next/app/api/admin/training/apply/route.ts` and `.../reset/route.ts`: pass
  `ip: resolveClientIdentity(request).ip`; `scripts/co-newbiz/manual-capture.ts` stays NULL.

No other route handlers change for `data_access_log.ip`: every direct route-owned
`logDataAccess` call site already passes `resolveClientIdentity(request).ip` from migration-0234
remediation (`transition-decision`, `conditions`, `kill-override-http`, `promote` route) and
`grantProjectMembership`/`setMnpiFlag`/`promoteOpportunity` already accept optional `ip`.

### 1.4 Decisions and compatibility (workstream 1)

- Only trusted normalized IPs are stored; untrusted direct requests produce NULL. No
  `X-Forwarded-For`/`X-Real-IP` parsing is added anywhere.
- `ip` is optional on every changed input/options type; existing test/library/CLI callers
  compile and write NULL. `removeFinancingEntry` gets a fifth optional positional argument rather
  than a breaking call-shape change.
- No schema change for `data_access_log`; retention policy unchanged.
- No `ip` is added to `logDataAccess` validation; the value arrives from the single trusted
  resolver or remains NULL.

## 2. Route-local inline authorization refusal auditing

### 2.1 Inventory and boundary

Design-time inventory on 2026-12-22: `forbidden(`/`unauthorized(` appear 192 times in 112
TypeScript files under `app/web-next/app` and `app/web-next/lib` (excluding tests and generated
files), including the ten central branches in `app/web-next/lib/auth.ts`. Route-local refusals are
the remaining direct returns and helper-owned returns. The central ten branches are not changed
by this workstream. `app/web-next/lib/mcp/http-server.ts`'s `unauthorized` is a transport-level
JSON-RPC 401 with `WWW-Authenticate`, not the `{data, meta, error}` route envelope, and is
explicitly excluded.

Use one trusted wrapper in `app/web-next/lib/auth-refusal-audit.ts`:

```ts
export interface RouteRefusalDenial {
  code: AuthDenialCode;          // fixed enum below
  detail: AuthRefusalDetail;     // fixed enum below
  actor?: string;                // defaults to auth.userId; anonymous only for pre-auth request refusals
}

export function withRouteRefusalAudit<T extends Response>(
  subject: AuthContext | Request | null | undefined,
  denial: RouteRefusalDenial,
  makeResponse: () => T,
): T;
```

- `subject` is the `AuthContext` from `authenticate(request)` when available, or the `Request`
  for pre-authentication refusals (`bearerPresent`, token `sessionGate` before authenticate).
  The helper reuses the existing `recordAuthDenial` / `recordAuthRefusal` path, the existing
  `AuthRequestContext` builder (moved to/exported as `buildAuditRequestContext(request)` so
  `auth.ts` and route-local callers share one parser), and the existing 60 s / 5,000-key dedupe
  map and key formula. It builds the response with the original `makeResponse` expression
  (`forbidden(code, message)`, `fail(...)`) exactly as before, calls `recordAuthDenial` inside a
  `try/catch` that never throws, and returns the response. External status, code, message,
  `details` and envelope shape stay unchanged.
- If no `requestContext` and no `Request` can be resolved (synthetic `AuthContext` literals in
  unit tests), the helper skips auditing with no DB access or side effect, matching the existing
  `auditAuthenticatedRefusal` contract.
- Do not wrap calls to `requireBusinessActor`, `requireAdmin` or `humanOnlyDenied`: those
  helpers already write `auth_denied.*` rows through the central refusal path and wrapping them
  again would not add information (dedupe would collapse it, but the call would be redundant).
- Dedupe is shared with the central gate: same `identityKey|actor?|routePrefix(path)|code` key,
  60,000 ms window, 5,000-key cap, mark-seen-before-insert. A route-local refusal and a central
  refusal with the same code/prefix/actor in one window share one row (first detail wins). This
  is the bounded amplification control and is intentional.
- Audit failure is swallowed exactly as in `recordAuthDenial` (structured
  `auth_refusal_audit_failed` log, response unchanged).

### 2.2 Denial code/detail mapping (fixed enums)

`AuthDenialCode` keeps the existing ten gate codes and adds six route-local authorization
codes. `AuthRefusalDetail` is a closed string union; every detail is a compile-time constant
(never caller input, never a credential or header value).

| External envelope code (unchanged) | Internal `code` (`action = auth_denied.<code>`) | Fixed `detail` values | Handling |
|---|---|---|---|
| `role_required` | `role_required` | `analyst_role_required` (default); `project_lead_required` for lead-only guards; `admin_role_required` for glossary admin operation | Wrap every route-local return; preserve original message and code |
| `role_forbidden` | `role_forbidden` | `admin_business_separation` | Wrap admin/business separation refusals |
| `admin_required` | `admin_required` | `admin_role_required` | Wrap route-local admin-required returns |
| `human_only` | `human_only` | `human_session_required` | Wrap route-local boundary-#2 human checks and `humanSessionDenied` bearer branch |
| `session_required` | `session_required` (new) | `cookie_session_required` | Wrap token/OAuth/proposal cookie-session gates |
| `insufficient_scope` | `insufficient_scope` | `bearer_propose_scope_required` (route-local propose scope) | Wrap `proposals/route.ts` propose-scope refusal |
| `agent_forbidden` | `agent_forbidden` (new) | `agent_identity_forbidden` | Wrap agent-boundary refusals |
| `insider_required` | `insider_required` (new) | `not_current_insider` | Wrap `requireInsiderIfMnpi` catch returns |
| `human_role_required` | `human_role_required` (new) | `human_role_grant_required` | Wrap `requireHumanRoleGrant`'s grant-missing branch |
| `lead_required` | `lead_required` (new) | `project_lead_required` | Dynamic mapped return from execution-baseline/policy-migration/pre-ic paths |
| generic `forbidden` (membership/insider catch in post-management scorecard) | `access_denied` (new) | `membership_or_insider_required` | Wrap the one generic `forbidden` catch; external code stays `forbidden` |
| `not_applicable_track`, `production_mode_delete_blocked`, `glossary_write_disabled`, `mnpi_share_blocked`, `approver_must_differ`, `clearer_must_differ`, `seat_not_assignable`, OAuth `issued.error` | none | none | Explicitly excluded domain/policy refusals; no new `auth_denied` row |

Exact shared helper sites that change:

- `app/web-next/lib/gate-integrity.ts`: `humanSessionDenied(request, null)` bearer-present
  branch wraps `forbidden("human_only", …)` with `subject = request`, actor `(anonymous)`, detail
  `human_session_required` (the later `humanOnlyDenied(auth, …)` call already audits via the
  central path); `requireHumanRoleGrant(auth, roles)` wraps its
  `forbidden("human_role_required", …)` with the auth context. `grantFailure` transaction
  failures continue to be recorded by the existing route `recordRefusal` calls (not duplicated
  as `auth_denied`).
- `app/web-next/lib/review/http.ts` `authorize()`: wrap the project-viewer
  `forbidden("role_required", …)` using its `ctx`.
- `app/web-next/app/api/opportunities/[id]/promote/route.ts`: wrap viewer `role_required` and
  admin `role_forbidden` returns.
- `app/web-next/app/api/proposals/[id]/confirm/route.ts` `humanSession`: wrap
  `session_required` and `agent_forbidden`; `app/web-next/app/api/proposals/[id]/reject/route.ts`
  wraps the same two returns.
- `app/web-next/app/api/tokens/route.ts`, `app/web-next/app/api/tokens/[id]/route.ts` and
  `app/web-next/app/api/oauth/authorize/route.ts` `sessionGate`/`requireHumanSession`: wrap both
  the pre-auth bearer-present and post-authenticate non-cookie `session_required` returns
  (`Request` subject with `(anonymous)` for the pre-auth branch; `ctx` for the authenticated
  branch).
- `app/web-next/lib/crud-handlers.ts` `handleCreate`/`handleUpdate`/`handleDelete`: wrap the
  viewer `role_required` returns using `env.ctx`.
- `app/web-next/lib/kill-override-http.ts` `listOverridesHandler`/`issueOverrideHandler`: wrap
  `insider_required` returns using `auth.auth`/`ctx`.
- `app/web-next/lib/closure-http.ts` `closureErrorResponse(err, refusalSubject?)`: add optional
  subject, wrap `agent_forbidden`; callers
  `app/web-next/app/api/opportunities/[id]/close/route.ts` and
  `app/web-next/app/api/projects/[id]/close/route.ts` pass `ctx`.
- `app/web-next/lib/pre-ic-capture.ts` `captureFailure(r, refusalSubject?)`: add optional
  subject, wrap returned `agent_forbidden`, `insider_required`, `lead_required`; callers
  `app/web-next/app/api/projects/[id]/pre-ic-captures/route.ts` and `.../adopt/route.ts` pass
  `ctx`; `not_applicable_track` stays excluded.
- All remaining route handlers with direct `forbidden(...)` / `unauthorized(...)` returns (the
  77 files with `forbidden("role_required"` and the other files carrying included codes, e.g.
  `projects/[id]/post-management/route.ts`, `conditions/[conditionId]/clear`,
  `execution-baseline`, `policy-migration`, `pmi/kickoff`, `dd-checklist/tailor/...`,
  `reviews/[id]/audit-sample`, `opportunities/[id]/checklist-screening`, `brownfield/.../eval-state`,
  `projects/[id]/business-case/*`, `waivers/[waiverId]`, `dimension-inputs/[rowId]/review`,
  `share-links`, `greenfield-scope`, `rules` etc.): wrap each existing return expression with
  `withRouteRefusalAudit(ctx, { code, detail }, () => forbidden(existingCode, existingMessage))`.
  Dynamic `forbidden(err.code, …)` branches call a small fixed mapper
  `routeRefusalDenialForEnvelopeCode(err.code)` and wrap only when it returns a mapping;
  excluded codes fall through to the original response untouched.

### 2.3 Explicitly excluded (no audit row added)

- Input validation `400` responses (`invalid_request`, field errors), `404`/`notFound`, `409`
  state conflicts, `422` rationale/evidence/profile failures, and all `429` rate-limit/throttle
  responses (`rateLimited`, login throttle, token issue cap).
- Domain/policy `403` codes that are not identity/role/session/grant authorization:
  `not_applicable_track`, `production_mode_delete_blocked`, `glossary_write_disabled`,
  `mnpi_share_blocked`, `approver_must_differ`, `clearer_must_differ`, `confirmer_must_differ`,
  `seat_not_assignable`,
  OAuth protocol `issued.error` values. `approver_must_differ`/`clearer_must_differ` already
  leave `<scope>.refused:*` rows through the existing gate-integrity `recordRefusal` mechanism
  where that mechanism applies; this design does not duplicate them.
- `app/web-next/lib/mcp/http-server.ts` transport-level `unauthorized` JSON-RPC 401.
- Central ten gate branches in `app/web-next/lib/auth.ts` (unchanged here; they already audit).
- No query string, token, cookie, CSRF value, password or header value is ever passed to the
  recorder; `target` is pathname only and `route` is `"<METHOD> <pathname>"` from the existing
  request-context builder.

### 2.4 Tests and compatibility (workstream 2)

New `tests/unit/route-local-refusal-audit.test.ts`: invoke representative real handlers/helpers
(promote route viewer/admin, `review/http` authorize, proposals confirm bearer/agent, gate
integrity bearer-present and `requireHumanRoleGrant`, token/oauth session gates, `crud-handlers`,
kill-override `insider_required`, `captureFailure`/`closureErrorResponse`, dynamic mapper,
excluded domain codes) and assert status/code/message/envelope remain byte-identical to the
pre-change expected response, `auth_denied.<code>` action, fixed detail, actor, pathname target,
route, trusted IP/User-Agent, no secret material, dedupe (same code/prefix/actor within 60 s →
one row; different code/prefix/actor or window expiry → new row), error path (audit failure logs
`auth_refusal_audit_failed` and response is still returned), and no rows for excluded 400/404/409/
422/429/domain-403 responses. Existing central refusal tests stay unchanged; any existing test
that asserts an exact `audit_log` row count or last row immediately after a route-local refusal
must be updated to filter by action (run the full suite in implementation).

## 3. Small hardening from the Row 2 security review

### 3.1 Extend `sanitizeAuditText` (C1 controls and bidi characters)

In `db/lib/access-control.ts`, extend the sanitizer character class:

```ts
export function sanitizeAuditText(value: string | null | undefined, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069]+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}
```

- Strips C0 controls, DEL, C1 controls (`U+0080`–`U+009F`), line/paragraph separators
  (`U+2028`/`U+2029`), bidi embedding/override characters (`U+202A`–`U+202E`) and bidi
  isolates (`U+2066`–`U+2069`), collapsing each run to one space, then trims and applies the
  existing caller cap (256 for User-Agent/route, 128 for detail/attempted user id).
- Applies to all existing `sanitizeAuditText` callers (audit origin columns, attempted login
  ids, and the chain canonicalization reads the already-stored/sanitized values). No change to
  valid printable text. Tests add direct sanitizer cases and `appendAudit` cases with C1/bidi
  characters in `user_agent`, `route`, `detail` and `attempted_user_id`.

### 3.2 Malformed/empty session cookie detail → `invalid_session`

In `app/web-next/lib/auth.ts`, replace the ambiguous `readCookie` return for the session lookup
with a tri-state cookie reader (shared by CSRF without changing its behavior):

```ts
type CookieLookup = { state: "absent" } | { state: "invalid" } | { state: "present"; value: string };
function readCookieState(request: Request, name: string): CookieLookup;
function readCookie(request: Request, name: string): string | undefined; // wrapper for CSRF: present value or undefined
```

- Parsing matches the current first-match semantics: split on `;`, trim, split on the first `=`,
  compare the name; on a match attempt `decodeURIComponent(rest.join("="))`. A decode failure,
  or a present session cookie with an empty value, yields `state: "invalid"`; absent cookie
  yields `"absent"`; valid value yields `"present"`.
- In `authenticate()`'s session branch: `"invalid"` sets the existing `sessionInvalid = true`
  without calling `validateSession`; `"present"` calls `validateSession` as today (null result
  sets `sessionInvalid`). The `detail` expression becomes
  `bearerRejection ?? (sessionInvalid ? "invalid_session" : "no_credentials")`, so a malformed
  or empty session cookie present writes `detail = invalid_session` instead of `no_credentials`.
- External response is unchanged: the same `401 unauthorized` ("Authentication required
  (session cookie or Bearer token).") envelope for malformed, bogus, expired or absent session
  cookies; no 500 (preserves FIND-0038 fix). CSRF cookie lookup keeps the current wrapper
  behavior: malformed/absent CSRF cookie still yields `csrf_missing` on a mutation with a valid
  session (existing behavior); CSRF detail is not changed by this row.
- Feature-detect no schema change; `/api/admin/audit-log?action=auth_denied.unauthorized`
  continues to return the same row shape with `detail` fixed to `invalid_session`.

### 3.3 Unauthorized dedupe pre-check and fail-safe classifier

- Add a read-only predicate in `app/web-next/lib/auth-refusal-audit.ts`:

```ts
export function isAuthDenialThrottled(input: {
  code: AuthDenialCode;
  actor: string;
  context: AuthRequestContext;
  nowMs?: number;
}): boolean;
```

  It computes the same `dedupeKey` as `recordAuthDenial` and returns true only when the key has
  an unexpired entry; it never mutates the map or sweeps. Expired entries return false.
- In `authenticate()`'s invalid-bearer branch, call the classifier only when not throttled:

```ts
if (!isAuthDenialThrottled({ code: "unauthorized", actor: ANONYMOUS_ACTOR, context: requestContext })) {
  bearerRejection = classifyBearerRejectionSafe(db, token);
}
```

  The subsequent `refuse("unauthorized", …)` still calls `recordAuthDenial`; when already
  throttled that call returns early with no row, and the detail is not persisted. This removes
  the extra token-classifier query from repeat anonymous token-guess attempts inside the window
  without changing any external 401 response.
- Keep `classifyBearerRejectionSafe` in `app/web-next/lib/auth.ts` as the fail-safe wrapper:
  any unexpected classifier error falls back to detail `token_rejected` and never turns the
  401/403 into a 500. Test a classifier failure path (e.g. missing `api_token` table / forced
  SQL error) and a repeat-request dedupe path.

## 4. Tamper-evident `audit_log`

### 4.1 Migration `0235_audit_log_chain.sql`

Next free migration after `0234_audit_origin_context.sql` is `0235`. The next free ADR after
`0238` was `0239`, but the parallel main delivery took `0239`
(`0239-agent-workspace-scope-model.md`), so this design's ADR is `0240`. Create
`db/migrations/0235_audit_log_chain.sql` with the standard header
(`-- @version 1.0.0`, `-- @reversible: true`, `-- ROLLBACK-SQL-BEGIN/END`, pre/post hook
comments) and purely additive statements:

```sql
ALTER TABLE audit_log ADD COLUMN chain_seq INTEGER;
ALTER TABLE audit_log ADD COLUMN prev_hash TEXT;
ALTER TABLE audit_log ADD COLUMN row_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_log_chain_seq
  ON audit_log(chain_seq) WHERE chain_seq IS NOT NULL;

CREATE TABLE IF NOT EXISTS audit_log_chain_head (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL CHECK (last_seq >= 0),
  last_hash TEXT NOT NULL,
  legacy_prefix_rows INTEGER NOT NULL CHECK (legacy_prefix_rows >= 0),
  updated_at TEXT
);

INSERT INTO audit_log_chain_head (id, last_seq, last_hash, legacy_prefix_rows, updated_at)
VALUES (1, 0, 'GENESIS', (SELECT COUNT(*) FROM audit_log), NULL);

CREATE TRIGGER IF NOT EXISTS audit_log_chain_head_no_delete
BEFORE DELETE ON audit_log_chain_head
BEGIN
  SELECT RAISE(ABORT, 'audit_log_chain_head is not deletable');
END;

CREATE TRIGGER IF NOT EXISTS audit_log_chain_head_singleton
BEFORE INSERT ON audit_log_chain_head
WHEN EXISTS (SELECT 1 FROM audit_log_chain_head WHERE id = 1)
BEGIN
  SELECT RAISE(ABORT, 'audit_log_chain_head is a singleton');
END;
```

- Existing rows are not updated, deleted or backfilled: `chain_seq`/`prev_hash`/`row_hash`
  stay NULL on every pre-0235 row. `legacy_prefix_rows` records the count of those rows at
  migration time without altering them. The existing append-only triggers
  `audit_log_no_delete` / `audit_log_no_update` remain effective; no new trigger is added to
  `audit_log` (the chain columns are populated by `appendAudit` only).
- Rollback block (inside `ROLLBACK-SQL-BEGIN/END`): drop the two head-table triggers, drop
  `audit_log_chain_head`, drop `idx_audit_log_chain_seq`, then drop `row_hash`, `prev_hash`,
  `chain_seq` from `audit_log` (reverse order). This is a schema-only rollback; chain fields
  written after migration are lost, and the official rollback remains backup restore (ADR-0014).
- Generated metadata: `app/web-next/prisma/schema.prisma` is regenerated with
  `bun run db:prisma-sync` (never hand-edited) and `bun run db:prisma-check` must pass;
  `docs/architecture/db-schema.md` gains the three nullable chain columns, the head table and
  the partial index in the `audit_log` row/section. The migration header cites this design and
  ADR-0240; `tests/unit/prisma-schema-structure.test.ts` stays green.

### 4.2 Hash calculation and canonical row payload

New pure module `db/lib/audit-chain.ts` (shared by `access-control.ts` and the verification
script):

- `AUDIT_CHAIN_GENESIS = "GENESIS"` and `AUDIT_CHAIN_VERSION = "co-newbiz-audit-chain-v1"`.
- `canonicalAuditChainPayload(row)`: deterministic JSON array (fixed field order, null
  normalized) of
  `[id, actor_user_id, action, target, created_at, ip, user_agent, route, detail, attempted_user_id, chain_seq, prev_hash]`,
  prefixed with `AUDIT_CHAIN_VERSION + "\n"`. The payload uses the exact stored values after
  origin sanitization/IP validation so verification can recompute from an `audit_log` row
  without access to application objects.
- `resolveAuditChainKeys(env = process.env)`: key configuration from env:
  - `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEYS` — optional JSON object mapping key id
    (`[A-Za-z0-9_-]{1,32}`) to non-empty secret. If set, it is the authoritative key map;
    malformed JSON, non-object, invalid key id or non-string/empty secret throws
    `audit_chain_hmac_config_invalid` (fail closed, never silently downgrade).
  - `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY_ID` — active key id (default `k1`).
  - `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY` — single-key shorthand used only when
    `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEYS` is unset; applies to the active key id. Empty/whitespace
    treated as unset.
  - If neither key env is set: active mode is unkeyed `sha256` with a one-time process warning
    (`[audit-chain] CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY unset; audit_log chain is unkeyed sha256`);
    this is the documented fallback for dev and a deployment that has not provisioned the key
    yet. If a key map is configured but the active key id is missing, append throws
    `audit_chain_hmac_config_invalid` (fail closed).
- `hashAuditChainRow(payload, keyConfig)`:
  - unkeyed: `sha256:<hex>` over `payload`, using `node:crypto` `createHash("sha256")`.
  - keyed: `hmac-sha256:<keyId>:<hex>` using `createHmac("sha256", secret)` over `payload`.
  `prev_hash` stores the previous row's full `row_hash` string (including algorithm/key-id
  prefix); the first chained row uses `prev_hash = "GENESIS"`. The key secret is never written
  to a row, log, error message or output.
- Key rotation: operators put old and new secrets in `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEYS` (e.g.
  `{"k1":"...","k2":"..."}`), set `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY_ID=k2` for new writes; old
  `k1` rows remain verifiable using the old entry in the map. Missing a referenced key id is a
  configuration error in verification, not a tamper verdict. The HMAC env names are added to
  `app/web-next/lib/root-env.ts` `SSOT_EXTRA_KEYS`, `.env.sample` and operations docs.
- Optional external anchor (no automatic export in this row): `verify-audit-chain.ts --json`
  prints the verified head (`last_seq`, `last_hash`) so an operator can copy the digest to an
  off-host log/WORM store; automatic SIEM/WORM export and notarization remain out of scope.

### 4.3 Serialized append under SQLite concurrency and existing transactions

`appendAudit` feature-detects schema support once per `Database` connection (a `WeakMap`
alongside the origin-column cache) via `PRAGMA table_info(audit_log)` plus
`sqlite_master` for `audit_log_chain_head`:

- All three chain columns absent and head table absent → keep the existing 9-column origin
  insert (or 5-column legacy insert on pre-0234 stubs).
- Some chain columns or head table partially present → throw
  `audit_chain_schema_mismatch` (fail closed; never write an unchained row into a partially
  migrated schema).
- Columns and head table present → chained write path. Missing head row or `UPDATE` changing
  zero rows throws `audit_chain_head_missing` (fail closed).

Chained append algorithm (synchronous `bun:sqlite`):

1. Compute the sanitized origin fields and `ip` exactly as today (before the transaction is not
   stateful; values are pure).
2. Run `writeChain()` under a transaction boundary:
   - If `db.inTransaction` is true: `db.transaction(writeChain)()` (bun:sqlite nests it as a
     `SAVEPOINT`; rollback of the savepoint restores the head row; the outer transaction
     retains its own commit/rollback semantics).
   - If `db.inTransaction` is false: `db.transaction(writeChain).immediate()` (`BEGIN
     IMMEDIATE` obtains the write lock before reading the head, serializing writers across
     connections under WAL; `busy_timeout=5000` in `db/client.ts` bounds lock waits).
3. Inside `writeChain()`:
   - Acquire/verify the write lock inside an existing transaction with
     `UPDATE audit_log_chain_head SET updated_at = ? WHERE id = 1` (the write also detects a
     stale read snapshot in WAL: SQLite raises `SQLITE_BUSY_SNAPSHOT`, the transaction fails
     and rolls back instead of writing a fork). If `changes !== 1`, throw
     `audit_chain_head_missing`.
   - `SELECT last_seq, last_hash FROM audit_log_chain_head WHERE id = 1`; `chain_seq =
     last_seq + 1`, `prev_hash = last_hash`.
   - `row_hash = hashAuditChainRow(canonicalAuditChainPayload(rowWithSeqAndPrev))`; insert the
     row with all 13 columns (`id, actor_user_id, action, target, created_at, ip, user_agent,
     route, detail, attempted_user_id, chain_seq, prev_hash, row_hash`).
   - `UPDATE audit_log_chain_head SET last_seq = ?, last_hash = ?, updated_at = ? WHERE id = 1`.
4. Any failure in the chain write rolls back its transaction/savepoint: no audit row and no
   head advance remain. Callers inside a business transaction see the error and their
   transaction can roll back (no silent skip); `recordAuthDenial` catches/logs as today so an
   auth refusal response is still returned unchanged. The unique partial index
   `idx_audit_log_chain_seq` is a last-line guard against duplicate sequence numbers.

Legacy/genesis handling:

- `audit_log_chain_head` is seeded at `last_seq = 0`, `last_hash = "GENESIS"`,
  `legacy_prefix_rows = COUNT(*)` at migration time. Pre-migration rows stay NULL and are
  reported by verification as the unverifiable legacy prefix (count checked against
  `legacy_prefix_rows`); they are never rewritten or hashed retroactively.
- First post-migration row is `chain_seq = 1`, `prev_hash = "GENESIS"`. All rows written through
  `appendAudit` after migration (including auth refusals, seed writes, training audits and
  background jobs) are chained regardless of caller.
- Direct `INSERT INTO audit_log` statements outside `appendAudit` (scripts/stubs/tests) keep
  legacy semantics only when used against pre-0235 schema stubs; on a migrated schema they
  would leave chain columns NULL and verification flags any NULL-chain row beyond the recorded
  legacy prefix count. Implementation updates production raw insert sites if any remain
  (`scripts/co-newbiz/align-existing-projects.ts` writes direct inserts; it must route through
  `appendAudit` or accept being flagged — see §4.5/open item).

### 4.4 Read-only verification script

New `scripts/co-newbiz/verify-audit-chain.ts` (registered in `scripts/SCRIPTS.md` in the
implementation PR, per script lifecycle governance):

- Usage: `bun scripts/co-newbiz/verify-audit-chain.ts [--db-path <path>] [--json]
  [--require-hmac]`; default path resolves like other `scripts/co-newbiz` read-only tools
  (`CO_NEWBIZ_DB_PATH` or `db/data/co-newbiz.sqlite`); opens a `bun:sqlite` connection with
  `{ readonly: true }`; never writes/creates the DB.
- Checks, streaming rows ordered by `chain_seq`:
  1. Schema presence: columns/index/head table exist; missing chain schema exits 2
     (`audit_chain_schema_missing`) with a clear "migration 0235 not applied" message.
  2. Legacy prefix: count of rows `chain_seq IS NULL` equals
     `audit_log_chain_head.legacy_prefix_rows`; report the legacy prefix count. A mismatch is
     an integrity failure (rows added/removed outside chain).
  3. Sequence continuity: chained rows start at `chain_seq = 1`, increment exactly by 1 with
     no duplicates/gaps; max sequence equals `head.last_seq`.
  4. Linkage: first chained row `prev_hash = "GENESIS"`; every later row's `prev_hash` equals
     the previous row's `row_hash`.
  5. Integrity: recompute `row_hash` from the canonical payload with the algorithm/key id
     encoded in `row_hash` and the configured key map; compare constant-time (or hex compare);
     report mismatching row sequence/id/reason without dumping sensitive field values.
  6. Head: `head.last_seq` and `head.last_hash` equal the last chained row; mismatch reports
     `head_mismatch`.
  7. Key config: for `hmac-sha256:<kid>`, resolve `<kid>` from env key map; missing key or
     malformed env exits 2 (`hmac_key_missing:<kid>` / `audit_chain_hmac_config_invalid`), not
     a tamper verdict. `--require-hmac` exits 2 when unkeyed `sha256:` rows exist or no key is
     configured.
- Exit codes: `0` verified (including valid unkeyed chain with an informational note), `1`
  integrity/tamper/gap/head/legacy-count failure, `2` usage/config/key/schema error. Output
  includes legacy prefix count, chain row count, first/last seq, head hash, unkeyed row count,
  and mismatch list; `--json` emits one JSON object for automation.
- Tests: `tests/unit/migration-0235-audit-log-chain.test.ts` (header/reversible rollback of
  triggers/table/index/columns, additive apply preserves legacy rows NULL and seeds head, append
  triggers remain, head delete/singleton triggers, fresh `runMigrations` integration),
  `tests/unit/audit-chain.test.ts` (genesis/sequence/hash determinism, sanitize+IP inclusion,
  HMAC key config/rotation/unkeyed fallback/fail-closed malformed env, legacy fallback on old
  stubs, transaction rollback and nested savepoint, two-connection append serialization,
  tamper/gap/head/legacy-count detection by `verify`), and
  `tests/unit/verify-audit-chain.test.ts` (CLI exit codes and JSON output on a temp DB,
  read-only behavior). Existing migration/audit tests remain green; `SELECT *` row-shape
  tests on migrated schemas gain nullable chain fields and are updated only where they assert
  exact column sets (new chain tests cover the new fields).

### 4.5 ADR and documentation obligations

Draft Proposed `docs/adr/0240-audit-log-tamper-evidence.md` (same date/spec reference, status
Proposed pending owner acceptance; accepted by the owner on 2026-12-22 per DEC-20261222-02) and add its `[0240](0240-audit-log-tamper-evidence.md)` row
to `docs/adr/README.md` so the ADR-index completeness gate in
`scripts/co-newbiz/audit-variant.ts` stays green. Implementation updates:

- `docs/architecture/db-schema.md`: audit_log row + migration 0235 subsection + head table and
  verification notes.
- `docs/security/security-model.md` (+ `_ko.md`): append-only remains the base control; hash
  chain/HMAC adds tamper evidence; legacy rows stay unverified prefix; HMAC env fallback and
  rotation documented; control test row updated.
- `docs/manuals/operations-manual.md` (+ `_ko.md`/`_ja.md`): operator verification command,
  exit codes, HMAC key provisioning/rotation, unkeyed warning, external head-digest copy
  procedure.
- `app/web-next/lib/root-env.ts` SSOT env allowlist + `.env.sample` + `scripts/SCRIPTS.md`
  registry row for `verify-audit-chain.ts`.
- Open implementation check: `scripts/co-newbiz/align-existing-projects.ts` direct
  `INSERT INTO audit_log` statements must switch to `appendAudit` or be documented as a
  legacy-script exception before a migrated schema runs them; `db/migrations/0033` rebuild
  already copies `audit_log_new SELECT * FROM audit_log` (pre-0235 history only) and is not
  re-run.

## 5. Admin audit UI display of the new audit columns

### 5.1 UI design (minimal, token-based, accessible)

Current `GET /api/admin/audit-log` already returns `id, actor_user_id, action, target,
created_at, ip, user_agent, route, detail, attempted_user_id`; `app/web-next/lib/api.ts`
`AuditLogRow` already declares the five optional nullable fields. This workstream only changes
the admin console rendering/state typing; no API schema change.

- **Keep the existing four columns** (Time, Actor, Action, Target) unchanged, preserving the
  current table/caption/filters/pager and default scanability. Add one compact fifth column
  with a per-row toggle button (`Details` / `Collapse`, `btn-ghost btn-sm`) matching the
  existing expandable-row pattern (`components/stages/route-decision/DecisionHistory.tsx`,
  which uses `aria-expanded`, `aria-controls`, one expanded row at a time and an inline `<dl>`
  detail row).
- **Expanded detail row**: `<tr>` containing `<td colSpan={5} id={detailPanelId}>` with a
  semantic `<dl>` grid of five labelled fields: IP (`ip`), User-Agent (`user_agent`), Route
  (`route`), Detail (`detail`), Attempted user id (`attempted_user_id`). Null/empty values
  render the localized "Not recorded" text (not a color-only or empty cell). User-Agent and
  route values use existing token classes for caption sizing, `break-words`,
  `overflow-wrap:anywhere` and `whitespace-pre-wrap` so long/control-stripped strings wrap
  inside the expanded row without widening/crushing the four main columns; detail/attempted id
  use the same caption treatment and `font-mono` where available (no new CSS token or literal
  color). No value is truncated with a title-only fallback; full stored string is in the DOM.
- **State/accessibility**: `useState<string | null>(expandedId)` keyed by row id; only one
  detail panel open at a time. Toggle is a real `<button type="button">` with
  `aria-expanded={open}`, `aria-controls={detailPanelId}` and an accessible name that includes
  the row's action/time (e.g. `Details for {action}`) while the visible label is
  `Details`/`Collapse`; panel id is generated from `useId()` plus row id. Keyboard: native
  Enter/Space toggles, focus remains on the toggle, no focus trap, Escape not required for a
  non-modal row; collapsed rows have no hidden focusable content. The table keeps
  `<caption className="sr-only">`, `aria-label`, `scope="col"` headers, and the existing
  keyboard-focusable `.table-scroll` region. No animation is added (so reduced-motion is
  unaffected); contrast uses existing semantic tokens (design-lint R2 clean); touch target is
  the existing `btn-sm` baseline.
- **State typing**: `useAdminData.ts` auditLog state changes from the inline five-field type to
  `useState<AuditLogRow[] | null>(null)` (already imported), and `AuditSection.tsx` query
  handler generic uses `AuditLogRow`; the data path then carries the additive origin fields.
- **i18n catalogs**: add identical keys to all active catalogs `app/web-next/locales/ko.json`,
  `en.json` and `ja.json` (registry `i18n/locales.json` lists all three active) under
  `admin.audit`:
  `colDetails`, `detailsToggle`, `collapseToggle`, `detailsAria` (with `{action}` param),
  `detailPanelAria`, `fieldIp`, `fieldUserAgent`, `fieldRoute`, `fieldDetail`,
  `fieldAttemptedUserId`, `notRecorded`. English source text: `Details`, `Collapse`,
  `Details for {action}`, `Audit detail fields`, `IP address`, `User agent`, `Route`,
  `Detail code`, `Attempted user ID`, `Not recorded`. No new key is added to inactive
  locales; `i18n-parity` / namespace-key tests enforce ko/en/ja key-set parity. No raw
  dynamic detail code translation is added (values display as stored machine-readable codes,
  consistent with Action/Target cells).

### 5.2 Accessibility

- **Target**: WCAG 2.1 AA for `/admin/audit` (`AuditPanel`).
- **Affected interaction areas**: keyboard toggle (Tab to row button, Enter/Space expand and
  collapse, visible focus, no trap), screen reader semantics (button `aria-expanded`/
  `aria-controls`, labelled `<dl>` terms/values, table caption and column headers, null values
  announced via localized "Not recorded"), contrast (existing tokens only; design-lint and
  contrast-check), text zoom/reflow and long-string wrapping inside `.table-scroll`, touch
  target size, no motion reliance. Status/values are expressed in text, never color alone.
- **Verification**: add `tests/unit/admin-audit-ui.test.ts` (render `AuditPanel` with sample
  rows containing all new fields and nulls in ko/en/ja; assert collapsed default, toggle
  `aria-expanded`/`aria-controls`/panel id wiring, one-row expansion, all five labels/values and
  "Not recorded", keyboard activation via button semantics, no raw color literals and
  long-value wrap classes; run `bun run design:lint`; i18n parity/namespace tests); run
  accessibility-audit/axe-core on the rendered page in the implementation preview; preserve the
  existing admin table checks.

### 5.3 Preview Verification (ADR-0070; workspace ADR-0065/ADR-0067 context)

Required evidence attached to the implementation PR/design evidence (not produced by this
design-only row):

1. Render `/admin/audit` at **two breakpoints** — 390px mobile and 1440px desktop — with the
   audit table loaded and at least one row containing all five new fields plus one row with
   null origin fields; capture ko/en screenshots (ja smoke) showing collapsed and expanded
   states, no horizontal clipping of the main columns and wrapped long User-Agent/route text.
2. Exercise **at least one key interaction** in the rendered preview: expand one row, inspect
   all five fields, collapse it, expand/collapse via keyboard (Tab + Enter/Space), confirm
   focus stays on the toggle and only one panel is open; record the automated visual-smoke
   output or screenshots with the interaction result.
3. Attach axe-core/accessibility-audit output (0 serious/critical violations, WCAG 2.1 AA) and
   `bun run design:lint` result; if no runnable preview is available, mark the implementation
   ticket blocked on environment rather than claiming completion.

## 6. Compatibility

- Workstream 1 fields are optional and additive; all existing unit tests, scripts and route
  callers compile with unchanged call shapes; CLI/library/background callers keep NULL
  `data_access_log.ip` where no trusted Request exists.
- Workstream 2 adds only audit rows for existing refusal returns; status, error code, message,
  `details`, headers and envelope structure are unchanged. Central ten-branch tests remain
  valid; route-local refusals reuse the existing 60 s dedupe/5,000-key cap and failure logging.
- Workstream 3 changes only `detail` for malformed/empty session cookies (from `no_credentials`
  to `invalid_session`), strips additional control/bidi characters, and adds a read-only
  throttle pre-check; external responses and CSRF behavior are unchanged.
- Workstream 4 migration `0235` is additive, nullable and reversible at the schema level
  (rollback drops new objects/columns; backup restore remains the official data rollback).
  `appendAudit` keeps the existing 9-column/5-column fallback for pre-0235 schemas and test
  stubs. Legacy audit rows stay NULL and untouched. No existing `audit_log` query or admin API
  contract breaks; additive fields remain nullable and optional in TypeScript.
- Workstream 5 keeps the default collapsed table visually equivalent to today (four columns +
  one details toggle); additive fields stay hidden until expanded; all JSON API fields were
  already additive from the prior design. Active locale catalogs gain the same keys.
- ADR-0240 is Accepted (owner acceptance 2026-12-22 per DEC-20261222-02) and implemented
  (migration 0235, chained `appendAudit`, `verify-audit-chain.ts`, tests); acceptance is not
  assumed by this design.

## 7. Tests and verification commands

### 7.1 New/updated tests

- Workstream 1: new `tests/unit/data-access-log-ip-followups.test.ts` (authenticated route
  request with trusted edge headers stores normalized IP on each changed path — scorecard,
  deal-structure actions, dimension-inputs/review, greenfield-scope confirm, site-announcement,
  industries bind/retire, gate snapshot/brief/decision paths, project MNPI read via
  `visibleProject`/`listVisibleProjectsFor`, pipeline start promotion, training apply/reset
  membership; spoofed `x-forwarded-for` ignored; untrusted request stores NULL; CLI/library
  calls omit ip and store NULL; exact 19-site inventory: six explicitly NULL functions remain
  NULL). Existing tests using `recordVentureScorecardCycle`, `recordNotApplicable`, `classify`,
  etc. stay compatible (no required arguments added to their existing inputs except optional
  fields).
- Workstream 2: new `tests/unit/route-local-refusal-audit.test.ts` (§2.4); update any test
  asserting exact `audit_log` row counts after a route-local refusal.
- Workstream 3: extend `tests/unit/auth-audit-origin.test.ts` (C1/bidi stripping through
  `appendAudit`), `tests/unit/auth-refusal-audit.test.ts` (malformed/empty cookie
  `invalid_session` with identical 401; absent `no_credentials`; malformed CSRF unchanged;
  throttle pre-check + classifier fail-safe), plus direct `sanitizeAuditText` cases.
- Workstream 4: `tests/unit/migration-0235-audit-log-chain.test.ts`,
  `tests/unit/audit-chain.test.ts`, `tests/unit/verify-audit-chain.test.ts`; update
  `tests/unit/prisma-schema-structure.test.ts` only if generated model snapshot changes
  (regenerate schema, don't hand-edit); keep migration-0234 tests and legacy stub tests green.
- Workstream 5: new `tests/unit/admin-audit-ui.test.ts`; i18n parity/namespace/catalog-gap
  tests automatically cover the new keys; existing design-lint and admin UI tests stay green.

### 7.2 Verification commands (implementation PR)

- Targeted: `bun test tests/unit/data-access-log-ip-followups.test.ts
  tests/unit/route-local-refusal-audit.test.ts tests/unit/auth-audit-origin.test.ts
  tests/unit/auth-refusal-audit.test.ts tests/unit/migration-0235-audit-log-chain.test.ts
  tests/unit/audit-chain.test.ts tests/unit/verify-audit-chain.test.ts
  tests/unit/admin-audit-ui.test.ts tests/unit/migration-0234-audit-origin-context.test.ts
  tests/unit/data-access-log-ip.test.ts tests/unit/security.test.ts
  tests/unit/prisma-schema-structure.test.ts`
- Full unit suite: `bun run test:unit`.
- Migration/schema: apply migrations on a temp DB, run `bun run db:prisma-sync`,
  `bun run db:prisma-check`; verify `PRAGMA foreign_key_check` empty and triggers
  `audit_log_no_delete` / `audit_log_no_update` still abort.
- Chain: `bun scripts/co-newbiz/verify-audit-chain.ts --db-path <temp-db> --json` after appending
  rows through the app; tamper test on a throwaway copy returns exit 1; missing key returns
  exit 2; `--require-hmac` returns exit 2 on unkeyed rows.
- UI: `bun run design:lint` (from `app/web-next`/root alias per repo), `bun run typecheck:web`,
  i18n tests, preview verification §5.3 with axe-core output attached.
- Governance: `bun scripts/co-newbiz/audit-variant.ts` (ADR-index and design-registry
  completeness gates) after ADR-0240 is indexed and this design is registered.

## 8. Out of scope

- **`request_id` propagation** — no request-id generation/propagation exists; not added to
  `audit_log` or routes.
- **Retention policy changes** — `audit_log`, the new `audit_log_chain_head` and chain fields
  remain outside automated retention/deletion; no retention policy or delete path is added.
- **Dev-server findings #1–#4 and #8** — accepted risk by owner decision (2026-12-21);
  unchanged, closure requirement stays as recorded in the prior design.
- **Seven `app:6636` findings assigned to `co-security`** — excluded from co-newbiz.
- **Login failed aggregate / spray-counter action** — not added; each failed login remains
  audited under the existing login throttle, and no new throttled aggregate action is created.
- **Malformed login JSON 400 and register-route refusals** — not audited; login 400 path and
  throttle 429 path keep current behavior (`login-throttle.test.ts` pins the 429 no-audit).
- **Automatic external/WORM/SIEM export of the audit chain** — not built; only the read-only
  verification script and its head-digest output for manual off-host anchoring are in scope.
- **Route-local refusal auditing for transport-level MCP HTTP 401 and domain/policy 403s** —
  listed in §2.3; no `auth_denied` rows for them.
- **Application code/tests/existing docs/memory changes in this Row 0** — this row only creates
  the design document, proposed ADR and spec registration; implementation follows after owner
  acceptance.

## 9. Decisions table (exact files/functions)

| # | Decision (files + functions) | Rationale / trade-off |
|---|---|---|
| D1 | Optional `ip?: string \| null` on input/options types of the request-reachable repository writers; logger calls forward `ip: input.ip ?? null` to `logDataAccess`; route handlers pass trusted `resolveClientIdentity(request).ip` (or `ctx.requestContext?.ip ?? null`). | Single additive mechanism; CLI/library/test callers stay NULL; no header parsing at repository layer. |
| D2 | `VisibilityOptions.ip` added in `db/repositories/project.repository.ts`; `logMnpiReads` forwards it; `app/web-next/lib/project-visibility.ts` `visibleProject`/`listVisibleProjectsFor` derive `ctx.requestContext?.ip ?? null`. | Covers all MNPI read routes without editing ~150 call sites; synthetic contexts remain NULL. |
| D3 | `app/web-next/lib/pipeline.ts` `advancePipeline`/`resumePausedPipelines` opts gain `ip`, `RuleCtx` carries it, promotion rule passes it to `promoteOpportunity`; pipeline start route passes trusted IP; CLI/watch-run omit → NULL. | Captures the request-driven automatic promotion while keeping background runs NULL. |
| D4 | `app/web-next/lib/training/engine.ts` `ApplyTrainingScenarioOptions`/`ResetTrainingScenarioOptions` and `ApplyInternalArgs` gain `ip`, forwarded to `ensurePlannedAccess` (`accounts.ts`) `grantProjectMembership`; apply/reset routes pass trusted IP; `manual-capture.ts` CLI omits. | Covers the one training `data_access_log` site without changing other training behavior. |
| D5 | Six repository logging functions with no request caller (`getVentureScorecard`, `persistCompletenessRecord`, `recordNotApplicable`, `getRecordedEvaluation`, `classify`, `supersede`) keep signatures and remain NULL. | Minimal diff; no unused fields until a request path exists. |
| D6 | `app/web-next/lib/auth-refusal-audit.ts` gets `withRouteRefusalAudit`, `isAuthDenialThrottled`, shared request-context builder export, extended `AuthDenialCode`/`AuthRefusalDetail`; `auth.ts` reuses the builder; wrapper is no-op without context/request and never throws. | One audited wrapper, byte-identical envelopes, safe with synthetic tests; reuse existing central recorder. |
| D7 | Fixed external→internal mapping (table §2.2) with new codes `session_required`, `agent_forbidden`, `insider_required`, `human_role_required`, `lead_required`, `access_denied`; details are compile-time constants; external codes/messages unchanged. | Deterministic forensic fields, no caller-controlled strings; no secret leakage. |
| D8 | Route-local refusals share `recordAuthDenial` dedupe (`identityKey|actor?|prefix|code`, 60 s, 5,000 keys, mark-seen-before-insert) and structured failure logging. | Bounds write amplification across gate + route-local refusals in one mechanism; first detail wins per window. |
| D9 | Wrap shared helper sites (`gate-integrity.humanSessionDenied`/`requireHumanRoleGrant`, `review/http.authorize`, `crud-handlers`, `kill-override-http`, closure/capture helpers with optional subject, token/oauth session gates, proposals, promote, all direct route returns listed in §2.2) without re-wrapping central `requireBusinessActor`/`requireAdmin`/`humanOnlyDenied` calls. | Covers the named examples and complete route-local authorization surface; avoids duplicate audit calls and behavior changes. |
| D10 | Exclude validation 400s, 404/409/422, 429 throttle, domain/policy 403 codes, MCP transport 401, and central ten branches. | Keeps scope to authorization/session/identity refusals; no write-amplification or response changes for non-authorization refusals. |
| D11 | `db/lib/access-control.ts` `sanitizeAuditText` strips `U+0000–U+001F`, `U+007F–U+009F`, `U+2028/U+2029`, `U+202A–U+202E`, `U+2066–U+2069` runs to one space, trims, slices `maxLen`. | Removes invisible bidi/control spoofing from audit display and future chain payloads; existing valid text unaffected. |
| D12 | `app/web-next/lib/auth.ts` adds tri-state `readCookieState` for session lookup (`absent`/`invalid`/`present`); malformed/empty session cookie sets `sessionInvalid` → `detail = invalid_session`; CSRF keeps wrapper semantics; response unchanged. | Correct forensic detail without changing 401 behavior or FIND-0038 robustness. |
| D13 | `isAuthDenialThrottled` read-only pre-check in invalid-bearer branch skips `classifyBearerRejectionSafe` when the unauthorized refusal is already inside the dedupe window; `classifyBearerRejectionSafe` stays fail-safe with `token_rejected` fallback. | Avoids classifier query on repeated anonymous token guessing while preserving deterministic detail on first refusal and no 500s. |
| D14 | New migration `db/migrations/0235_audit_log_chain.sql`: nullable `chain_seq`, `prev_hash`, `row_hash` + unique partial index on `chain_seq`; singleton `audit_log_chain_head` seeded `(last_seq=0,last_hash='GENESIS',legacy_prefix_rows=COUNT(*))` with delete/singleton triggers; reversible drop block. | Additive, no legacy rewrite, preserves append-only triggers; rollback schema-only, backup restore official (ADR-0014). |
| D15 | New `db/lib/audit-chain.ts`: canonical v1 JSON payload, `sha256`/`hmac-sha256:<kid>` hashes, env key map `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEYS` / `_KEY_ID` / `_KEY`, fail-closed malformed config, one-time unkeyed warning fallback, key rotation via map. | Tamper-evident chain with optional keyed protection; no secrets in rows/logs; rotation verifiable for old key ids. |
| D16 | `appendAudit` feature-detects chain schema per `Database` (old 9/5-column fallback; partial schema fails closed); chained write uses `BEGIN IMMEDIATE` at top level, nested `SAVEPOINT` inside existing transactions, head-row update lock before read, insert + head update in one atomic unit; missing head fails closed. | Serializes chain safely under WAL concurrency and existing transactions; no forks or silent unchained rows; preserve old stub compatibility. |
| D17 | New read-only `scripts/co-newbiz/verify-audit-chain.ts` checks schema, legacy prefix count, contiguous seq, prev_hash linkage, recomputed row hashes, head match, key resolution; exit 0/1/2; `--json` head digest for manual off-host anchoring; no automatic export. | Operationally verifiable tamper evidence with honest legacy-prefix limitation; external WORM export deferred. |
| D18 | Draft Proposed `docs/adr/0240-audit-log-tamper-evidence.md` and index row `[0240]` in `docs/adr/README.md`; implementation updates db-schema, security-model, operations manuals, root-env allowlist, `.env.sample`, `scripts/SCRIPTS.md`. | Records the schema/auth-model decision (ADR trigger) and keeps ADR-index completeness gate green; implemented and owner-accepted 2026-12-22 per DEC-20261222-02. |
| D19 | Admin `AuditSection.tsx` keeps four columns, adds fifth per-row Details toggle (`aria-expanded`/`aria-controls`, one open row) and expanded `<tr><td colSpan={5}>` `<dl>` for `ip`, `user_agent`, `route`, `detail`, `attempted_user_id`; nulls show localized "Not recorded"; `useAdminData.ts` uses `AuditLogRow[]`; no API change. | Minimal accessible display consistent with existing DecisionHistory expandable-row pattern and Onyx tokens; preserves current scanability and mobile layout. |
| D20 | Add keys `colDetails`, `detailsToggle`, `collapseToggle`, `detailsAria`, `detailPanelAria`, `fieldIp`, `fieldUserAgent`, `fieldRoute`, `fieldDetail`, `fieldAttemptedUserId`, `notRecorded` under `admin.audit` in `app/web-next/locales/{ko,en,ja}.json`; include WCAG 2.1 AA Accessibility section and ADR-0070 Preview Verification evidence requirement. | All active locale catalogs remain key-parity clean; UI change carries required accessibility/preview verification before completion. |

## 10. Open trade-offs and owner decisions

- **HMAC provisioning vs unkeyed fallback**: the chain is always tamper-evident against
  accidental/naive edits, but an attacker able to rewrite the SQLite file can recompute an
  unkeyed SHA-256 chain. Production should provision `CO_NEWBIZ_AUDIT_CHAIN_HMAC_KEY` (or the
  key map) and run verification with `--require-hmac`; the design chooses a warning +
  `--require-hmac` opt-in rather than failing app boot or audit writes when the key is unset.
  Malformed/partial HMAC config fails closed. Owner may prefer requiring the key in production
  boot in a later hardening row.
- **Legacy prefix**: rows before migration 0235 are not hashed (no rewrite of append-only
  history). Verification proves only the count of the legacy prefix via the seeded head
  `legacy_prefix_rows`; content integrity of legacy rows rests on backup/append-only controls.
- **No automatic external anchoring**: verification reports the head digest for manual off-host
  copy; a scheduled external export/notarization can be added later without schema changes.
- **Route-local coverage vs domain 403s**: the mapping deliberately audits identity/role/
  session/grant/insider refusals and leaves domain/policy 403s (track applicability, decision
  separation-of-duties codes already recorded by gate-integrity `recordRefusal`, MNPI share
  policy, system-mode block) outside `auth_denied.*`. Owner can request expansion via a later
  fixed mapping if forensic need outweighs write volume.
- **Unused repository writers**: six of the 19 repository sites remain NULL because no request
  caller exists; if new routes call them, they must add the optional `ip` field in that change.
- **UI detail disclosure**: fields are behind a Details toggle rather than five additional
  always-visible columns to keep the four-column audit table scannable and mobile-safe; the
  trade-off is one extra interaction per row for origin inspection. Preview verification
  evidence is required before completion.
- **ADR-0240 status**: Accepted (owner acceptance 2026-12-22 per DEC-20261222-02) — implemented
  on `main` via PR #1320 (merge commit `cc972da27`), Row 2 security review PASS, full unit
  suite green.
