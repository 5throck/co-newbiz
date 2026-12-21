---
lang: en
date: 2026-12-21
status: implemented
owner: security-engineer
spec: 2026-12-21-auth-audit-findings-remediation-design
---

# Auth Audit Findings Remediation — Gate Refusal Auditing, Audit Origin Context and Trusted Actor Attribution

This design covers the two remaining in-scope code findings for co-newbiz from the
2026-12-21 web assessment report (`findings-20261221-124725.md`):

- **Finding #6 (MEDIUM, finding record #38)** — the central auth gate writes no audit
  record for any 401/403 authentication, CSRF, scope or role refusal.
- **Finding #7 (MEDIUM, finding record #37)** — authentication-event audit records omit
  source IP and trust the unauthenticated client-supplied `userId` as actor/target;
  `data_access_log.ip` is left NULL at both `access-control.ts` call sites.

Out of scope: the seven `app:6636` findings assigned to `co-security`, and the
accepted-risk dev-server findings (#1–#4, #8). The five earlier findings of this report
(#1–#5) are already addressed by
`docs/designs/2026-12-21-web-assessment-dev-findings-remediation-design.md`.

## Problem

1. **Gate refusals are invisible in `audit_log` (finding #6).**
   `app/web-next/lib/auth.ts` imports no audit module. Its ten refusal branches return
   `unauthorized(...)` / `forbidden(...)` directly with no row written:
   - `unauthorized` (lines 153-158)
   - `insufficient_scope` (lines 160-173)
   - `csrf_rejected` (lines 180-182)
   - `csrf_missing` (lines 188-190)
   - `csrf_token_mismatch` (lines 191-194)
   - `must_change_password` (lines 198-203)
   - `human_only` (`humanOnlyDenied`, lines 225-229)
   - `admin_required` (`requireAdmin`, lines 231-236)
   - `role_forbidden` and `role_required` (`requireBusinessActor`, lines 246-256)

   `validateApiToken()` (`db/lib/api-tokens.ts:129-184`) returns `null` silently for
   unknown, revoked, expired, non-personal and inactive-account tokens (line 141), so the
   gate cannot even tell which token state caused a 401. Anonymous route sweeps, token
   guessing, CSRF probing and role/scope probing leave no application audit trail.

2. **Origin context does not exist on `audit_log`, and actor attribution is spoofable
   (finding #7).**
   `appendAudit()` (`db/lib/access-control.ts:38-49`) inserts only
   `(id, actor_user_id, action, target, created_at)`. `AuthenticateOptions`
   (`db/lib/accounts.ts:184-188`) carries only `{userId, password, now}` — no request
   origin. Every `login_failed`, `account_locked` and `login` row
   (`db/lib/accounts.ts:227,250,251,258,264,268,277`) therefore has no IP, User-Agent or
   route, and on every failure branch `actor_user_id` and `target` are both
   `opts.userId.trim()` — a string chosen by the unauthenticated caller before any
   credential is verified (e.g. `' OR '1'='1` or `<script>alert(1)</script>` land in
   `actor_user_id` and `target`).

3. **`data_access_log.ip` is never populated (finding #7, second limb).**
   `logDataAccess()` (`db/lib/access-control.ts:65-80`) accepts `ip?: string | null`, but
   `grantProjectMembership()` (`db/lib/access-control.ts:151-158`) and `setMnpiFlag()`
   (`db/lib/access-control.ts:329-336`) omit it, so the column is always NULL at both
   call sites. Three route-owned `logDataAccess` call sites also omit it.

4. **No write-amplification control exists for refusal auditing.**
   Adding an `audit_log` row to every 401/403 would let an anonymous scanner flood the
   append-only audit table by probing hundreds of routes. The gate needs a bounded
   in-memory dedupe before it can audit every refusal.

## Design

### 1. `audit_log` origin columns — migration 0234

New additive migration `db/migrations/0234_audit_origin_context.sql` (next free number
after `0233_localization_request_index.sql`). Header follows the migration convention
(`-- @version 1.0.0`, `-- @reversible: true (...)`, `ROLLBACK-SQL-BEGIN/END`,
pre-hook/post-hook comments).

Columns added with `ALTER TABLE audit_log ADD COLUMN` (all nullable `TEXT`):

| Column | Stored value | Bound / sanitization |
|---|---|---|
| `ip` | Trusted normalized client IP from `resolveClientIdentity(request).ip` | Validated at the writer with `node:net` `isIP()`; anything else stored as NULL. Never a forwarding header value. |
| `user_agent` | Request `User-Agent` header | Control characters stripped, trimmed, max 256 chars |
| `route` | `"<METHOD> <pathname>"` (query string stripped) | Control characters stripped, max 256 chars |
| `detail` | Bounded machine-readable sub-reason (fixed enum strings only; see section 3) | Control characters stripped, max 128 chars |
| `attempted_user_id` | Sanitized claimed login user id for pre-auth login events | Control characters stripped, trimmed, max 128 chars |

Plus one partial index for forensics lookups by attempted id:

```sql
CREATE INDEX IF NOT EXISTS idx_audit_log_attempted_user
  ON audit_log(attempted_user_id, created_at DESC)
  WHERE attempted_user_id IS NOT NULL;
```

Rollback (inside `-- ROLLBACK-SQL-BEGIN/END`): drop the index, then
`ALTER TABLE audit_log DROP COLUMN` for each of the five columns. The migration is
purely additive (`@reversible: true`); rollback drops only the added columns and index,
and the official rollback path remains the pre-migration backup restore (ADR-0014). The
append-only triggers `audit_log_no_delete` / `audit_log_no_update`
(`db/migrations/0008_accounts_and_pii.sql:123-133`, recreated in `0033`) do not
reference the new columns and stay intact.

Decisions on columns considered but NOT added:

- **No `outcome` column.** The action already encodes the outcome:
  `auth_denied.<code>` rows are denials, `login` is success, `login_failed` /
  `account_locked` are failures. A separate `outcome` column would duplicate state that
  could drift.
- **No `request_id` column.** No request-id propagation mechanism exists (the app does
  not emit or return a request id), so a locally generated id could not be correlated to
  an edge log or client report and would defeat dedupe. Deferred until a request-id is
  generated at the edge/proxy and returned in responses.
- **`data_access_log.ip` is unchanged** (column already exists in migration 0002 and in
  Prisma).

Metadata files that change with the migration (implementation row, not this design row):

- `docs/architecture/db-schema.md`: update the §9 `audit_log` row (line 167) with the
  five nullable origin columns; add a short subsection (next §10.x, "Audit Origin
  Metadata — migration 0234") describing writers and values; reword line 238's
  "`audit_log` has no metadata column" to "no free-form metadata column (only the
  bounded origin columns from migration 0234)".
- `app/web-next/prisma/schema.prisma`: regenerate with `bun run db:prisma-sync` (never
  hand-edit); the generated `model audit_log` (currently lines 224-233) gains the five
  optional fields and the index mapping. `tests/unit/prisma-schema-structure.test.ts`
  must stay green.
- `docs/manuals/operations-manual.md` / `_ko.md` / `_ja.md` lines 180-185: the lockout
  verification reads `login_failed` rows with `?actor=lockout-probe`; update the expected
  `actor_user_id = lockout-probe` text to "actor is `(anonymous)`, the attempted id is in
  `attempted_user_id` / `target`; the `?actor=` filter still finds the rows".
- `docs/security/security-model.md` (and `_ko.md` counterpart): note that auth-event
  audit rows carry trusted origin metadata (ip / user_agent / route) and an anonymous
  sentinel for pre-auth failures.

### 2. Audit writer extension — `db/lib/access-control.ts` `appendAudit()`

Extend `AuditEntry` (lines 26-31) additively:

```ts
export const ANONYMOUS_ACTOR = "(anonymous)";

export interface AuditEntry {
  actor: string;
  action: string;
  target: string;
  now: string;
  ip?: string | null;
  userAgent?: string | null;
  route?: string | null;
  detail?: string | null;
  attemptedUserId?: string | null;
}
```

`appendAudit()` behavior:

- Keep `const attributed = applySeedAuditContext(entry)` first. `applySeedAuditContext`
  spreads the entry (`db/lib/seed-audit.ts`), so origin fields pass through unchanged
  and training-seed provenance behavior is untouched (seed callers omit origin fields →
  NULL columns).
- `ip`: store only when `typeof ip === "string" && isIP(ip)` (`node:net`), else NULL.
- `userAgent` / `route` / `detail` / `attemptedUserId`: run through a new exported
  `sanitizeAuditText(value, maxLen)` helper — replace C0 controls, DEL, U+2028/U+2029
  with a single space, trim, slice to `maxLen` (256 for UA/route, 128 for detail and
  attempted id). Empty string becomes NULL. Never let a newline reach a text column.
- **Backward compatibility with pre-migration / stub schemas.** `appendAudit` checks
  once per `Database` connection (a `WeakMap<Database, boolean>` cache) whether
  `PRAGMA table_info(audit_log)` contains an `ip` column. When present it inserts all
  nine columns; when absent (old backups, CLI on a pre-migration DB, and eight existing
  unit tests that stub a 5-column `audit_log` table) it falls back to the legacy
  five-column `INSERT` and ignores origin fields. A fresh `Database` object per test
  gets a fresh probe; tests that add columns after a first `appendAudit` call must use a
  new `Database`.
- `actor` / `target` are not globally rewritten by `appendAudit` (existing callers keep
  their exact strings); the login path sanitizes its attempted id before passing it
  (section 4).

### 3. Central auth-gate refusal auditing (finding #6)

#### 3.1 Request context propagation

Add to `AuthContext` (`app/web-next/lib/auth.ts:46-54`) an optional field so existing
synthetic `AuthContext` objects (e.g. `tests/unit/business-actor-guard.test.ts`) and
manual constructions keep compiling:

```ts
export interface AuthRequestContext {
  method: string;
  path: string;        // pathname only, query string stripped
  identityKey: string; // resolveClientIdentity(request).key (trusted bucket key)
  ip: string | null;   // resolveClientIdentity(request).ip (trusted or null)
  userAgent: string | null;
}

export interface AuthContext {
  // ... existing fields unchanged ...
  requestContext?: AuthRequestContext;
}
```

`authenticate(request)` resolves the context once per call at the top:

- `method`: `request.method`
- `path`: `new URL(request.url).pathname` inside a `try/catch`, falling back to `"/"` so
  a malformed URL can never turn a refusal into a 500
- `identityKey` / `ip`: `resolveClientIdentity(request)` from
  `app/web-next/lib/client-identity.ts` (trusted `CF-Connecting-IP` only behind the
  declared Cloudflare edge AND the edge secret; otherwise the shared `untrusted-direct`
  bucket; `X-Forwarded-For` / `X-Real-IP` are never read)
- `userAgent`: `request.headers.get("user-agent")` (sanitized/bounded by `appendAudit`)

The context is attached to every constructed `AuthContext` (delegated principal,
bearer token, cookie session) and passed directly to the pre-auth refusal recorder.
No route handler signature changes; `requireAdmin`, `requireBusinessActor` and
`humanOnlyDenied` keep their existing signatures and all 271 caller files keep working.

#### 3.2 Refusal recorder module

New module `app/web-next/lib/auth-refusal-audit.ts`:

- `type AuthDenialCode` = the ten refusal codes.
- `recordAuthDenial(db, input)` where `input = { code, actor, context, detail?, nowMs? }`.
- `resetAuthRefusalAuditForTests()` clears the dedupe map (optional `nowMs` on the
  recorder lets window-expiry tests avoid sleeping).

Behavior:

1. **Throttle/dedupe (write-amplification control).** In-memory `Map<string, number>`
   keyed by `${context.identityKey}|${routePrefix(context.path)}|${code}`:
   - `routePrefix(path)` = `"/" + first two non-empty pathname segments joined` (routes
     are `/api/<resource>/...`, so `/api/admin/audit-log` → `/api/admin`,
     `/api/projects/<id>/conditions` → `/api/projects`, `/api/auth/login` →
     `/api/auth`). This bounds unique keys to roughly 10 codes × a small set of API
     prefixes per identity.
   - Window: 60,000 ms, constant `AUTH_DENIAL_AUDIT_WINDOW_MS`. First refusal per key
     in a window writes one row; later ones are skipped.
   - Map cap: `AUTH_DENIAL_AUDIT_MAX_KEYS = 5_000`; expired entries are swept and the
     oldest insertion evicted (same bounded-map pattern as `app/web-next/lib/login-throttle.ts`).
   - The key is marked seen before the insert attempt, so a failing audit write cannot
     cause a retry storm.
   - Trade-off: with no trusted edge configured, every direct caller shares the
     `untrusted-direct` bucket, so anonymous refusals collapse to at most one row per
     prefix+code per minute globally. Production configures the Cloudflare edge
     (`docs/runbooks/deployment.md` §8), where each trusted IP (or IPv6 /64) gets its
     own window.
2. **Audit row shape.**
   - `action`: `"auth_denied.<code>"` — `auth_denied.unauthorized`,
     `auth_denied.insufficient_scope`, `auth_denied.csrf_rejected`,
     `auth_denied.csrf_missing`, `auth_denied.csrf_token_mismatch`,
     `auth_denied.must_change_password`, `auth_denied.human_only`,
     `auth_denied.admin_required`, `auth_denied.role_forbidden`,
     `auth_denied.role_required`.
   - `actor`: `ANONYMOUS_ACTOR` (`"(anonymous)"`) for the pre-auth `unauthorized`
     branch; the authenticated `auth.userId` for the nine post-authentication branches
     (scope, CSRF, must-change-password, human-only, admin and role checks have a
     proven identity).
   - `target`: `context.path` (bounded pathname; query string is never recorded).
   - `route`: `"<METHOD> <path>"`, `ip`: `context.ip`, `userAgent`: `context.userAgent`.
   - `detail`: fixed enum only, never caller input:
     - `unauthorized`: `no_credentials` (no bearer header, no session cookie),
       `invalid_session` (cookie present, `validateSession` returned null), or a token
       rejection code from 3.4.
     - `insufficient_scope`: `bearer_read_scope_mutation`.
     - `csrf_rejected`: `origin_mismatch`; `csrf_missing`: `csrf_cookie_missing`;
       `csrf_token_mismatch`: `csrf_header_mismatch_or_absent`.
     - `must_change_password`: `password_change_required`.
     - `human_only`: `bearer_or_agent_identity`.
     - `admin_required`: `role_not_admin`.
     - `role_forbidden`: `admin_business_separation`.
     - `role_required`: `viewer_write_denied`.
   - **Secrets are never recorded**: no `Authorization` header value, bearer token,
     cookie value, CSRF cookie/header value, password or token hash is ever passed to
     the recorder; `detail` values are constants; the route strips the query string.
3. **Failure handling.** `recordAuthDenial` wraps `getDb()`/`appendAudit()` in
   `try/catch`. On failure it writes one structured line via
   `console.error(JSON.stringify({ event: "auth_refusal_audit_failed", action, code,
   route, error: message }))` (no headers, cookies, tokens, attempted ids or IP) and
   returns. The refusal response is created and returned exactly as before; an audit
   failure never blocks or alters the 401/403.

#### 3.3 Refusal branches wiring (`app/web-next/lib/auth.ts`)

Inside `authenticate()` each refusal return is rewired through a small local helper
`refuse(requestContext, authOrNull, code, httpStatus, detail, responseFactory)` that
calls `recordAuthDenial` and then returns `responseFactory()` (the same `unauthorized` /
`forbidden` call and message as today — external bodies are byte-for-byte unchanged):

| Branch (current lines) | HTTP | action | actor | detail |
|---|---|---|---|---|
| `unauthorized` (153-158) | 401 | `auth_denied.unauthorized` | `(anonymous)` | `no_credentials` / `invalid_session` / token rejection code |
| `insufficient_scope` (160-173) | 403 | `auth_denied.insufficient_scope` | `auth.userId` | `bearer_read_scope_mutation` |
| `csrf_rejected` (180-182) | 403 | `auth_denied.csrf_rejected` | `auth.userId` | `origin_mismatch` |
| `csrf_missing` (188-190) | 403 | `auth_denied.csrf_missing` | `auth.userId` | `csrf_cookie_missing` |
| `csrf_token_mismatch` (191-194) | 403 | `auth_denied.csrf_token_mismatch` | `auth.userId` | `csrf_header_mismatch_or_absent` |
| `must_change_password` (198-203) | 403 | `auth_denied.must_change_password` | `auth.userId` | `password_change_required` |
| `humanOnlyDenied` (225-229) | 403 | `auth_denied.human_only` | `auth.userId` | `bearer_or_agent_identity` |
| `requireAdmin` (231-236) | 403 | `auth_denied.admin_required` | `auth.userId` | `role_not_admin` |
| `requireBusinessActor` admin (251) | 403 | `auth_denied.role_forbidden` | `auth.userId` | `admin_business_separation` |
| `requireBusinessActor` viewer write (252-254) | 403 | `auth_denied.role_required` | `auth.userId` | `viewer_write_denied` |

`humanOnlyDenied(auth, message)`, `requireAdmin(auth)` and
`requireBusinessActor(auth, mode, opts)` get a small internal helper
`auditAuthenticatedRefusal(auth, code, detail)` that returns immediately when
`auth.requestContext` is absent (synthetic contexts in unit tests, no DB access and no
side effects), and otherwise calls `recordAuthDenial` with `actor: auth.userId`. This is
why `tests/unit/business-actor-guard.test.ts` (constructs `AuthContext` literals with no
`requestContext`) stays unchanged and pure; every production caller comes from
`authenticate(request)` and therefore carries the context.

#### 3.4 Invalid bearer tokens

Keep `validateApiToken(db, token)` signature and behavior unchanged. Add a read-only
classifier in `db/lib/api-tokens.ts`:

```ts
export type ApiTokenRejection =
  | "token_unknown" | "token_not_personal" | "token_revoked"
  | "token_expired" | "token_inactive_account" | "token_rejected";

export function classifyApiTokenRejection(db, token, nowIso?): ApiTokenRejection
```

It hashes the token exactly as `validateApiToken` does and runs one `SELECT` over
`api_token LEFT JOIN app_user` by `token_hash`, with precedence: row missing →
`token_unknown`; `kind !== 'personal'` → `token_not_personal` (OAuth tokens are
audience-bound to `/api/mcp`); `revoked_at IS NOT NULL` → `token_revoked`;
`expires_at <= now` → `token_expired`; joined account status missing or not `active` →
`token_inactive_account`; otherwise `token_rejected`. It writes nothing and returns no
token material.

In `authenticate()`'s bearer branch: valid token → unchanged authenticated path;
invalid token → compute the classifier code and emit the ordinary `unauthorized`
refusal with that code as `detail`. The external response stays the uniform
`401 unauthorized` ("Authentication required (session cookie or Bearer token).") for
every token state. The classifier runs only on the invalid path (no extra query on a
valid request).

### 4. Login-event origin and actor attribution (finding #7)

#### 4.1 `AuthenticateOptions` origin

Extend `db/lib/accounts.ts:184-188` additively:

```ts
export interface AuthenticateOrigin {
  ip?: string | null;
  userAgent?: string | null;
  route?: string | null;
}

export interface AuthenticateOptions {
  userId: string;
  password: string;
  now: string;
  origin?: AuthenticateOrigin;
}
```

`origin` is optional so every existing direct caller (tests, any CLI) keeps compiling
and produces NULL origin columns.

`app/web-next/app/api/auth/login/route.ts`: it already resolves
`const identity = resolveClientIdentity(request)` at line 32. Build
`origin = { ip: identity.ip, userAgent: request.headers.get("user-agent"), route: "POST /api/auth/login" }`
and pass it into `authenticateAccount(getDb(), { userId, password, now, origin })`
(lines 59-63). Untrusted/direct requests get `ip: null` (never a caller-controlled
header value); the trusted normalized IP when the Cloudflare edge is configured.

#### 4.2 Actor attribution rule

| Event | `actor_user_id` | `target` | `attempted_user_id` | origin columns | `detail` |
|---|---|---|---|---|---|
| `login_failed` (any failure: unknown user, wrong password, disabled, pending, lockout arm) | `ANONYMOUS_ACTOR` (`"(anonymous)"`) | sanitized attempted user id | sanitized attempted user id | from `origin` | `unknown_user` / `wrong_password` / `account_disabled` / `account_pending` |
| `account_locked` (5th failure) | `ANONYMOUS_ACTOR` | sanitized attempted user id | sanitized attempted user id | from `origin` | `lockout_threshold` |
| `login` (success) | authenticated `opts.userId` (the verified account row id) | session id (unchanged) | NULL | from `origin` | NULL |

Rule: **an unauthenticated caller's chosen `userId` is never written as
`actor_user_id`.** Before authentication the actor is the fixed sentinel
`ANONYMOUS_ACTOR` exported from `db/lib/access-control.ts`; the claimed id is kept only
as data in `target` and `attempted_user_id`, sanitized through
`sanitizeAuditText(opts.userId, 128)` (control characters / newlines stripped, trimmed,
128-char cap). After successful authentication the actor is the verified `userId`.

Every write site in `authenticate()` (`db/lib/accounts.ts` lines 227, 250, 251, 258,
264, 268, 277) is updated to pass `ip`, `userAgent`, `route` from `opts.origin`,
`attemptedUserId` and `detail` per the table. The returned `AuthenticateResult` and all
HTTP response shapes stay unchanged.

#### 4.3 Audit readers and UI impact

- `app/web-next/app/api/admin/audit-log/route.ts`:
  - SELECT extends to `id, actor_user_id, action, target, created_at, ip, user_agent,
    route, detail, attempted_user_id` (additive fields in the JSON rows; existing five
    keys unchanged). `before` / `action` / `limit` behavior unchanged.
  - The `actor` query filter changes to
    `(? IS NULL OR actor_user_id = ? OR attempted_user_id = ?)` so the documented
    operational lookup `GET /api/admin/audit-log?action=login_failed&actor=<id>` still
    finds failed-login rows now that `actor_user_id` is `(anonymous)`. (The route builds
    the SQL with positional parameters; add the third actor parameter.)
- `app/web-next/lib/api.ts` `AuditLogRow` (lines 274-280): add optional nullable fields
  `ip`, `user_agent`, `route`, `detail`, `attempted_user_id` (type-level addition).
- `app/web-next/components/admin/console/useAdminData.ts` (auditLog state, lines 36-42)
  and `AuditSection.tsx`: unchanged. They render only the existing five columns; extra
  JSON properties are ignored. For failed logins the rendered actor cell shows
  `(anonymous)` and the target cell shows the attempted id (bounded/sanitized) — no
  layout, token or component change. `GET /api/admin/audit-log/stats` is unchanged;
  `byActor` will include an `(anonymous)` bucket.
- Existing tests whose expectation encodes the old actor/target rule are updated
  explicitly in the Tests section.

### 5. `data_access_log.ip` population

- Add `ip?: string | null` to `GrantMembershipOptions` and `SetMnpiFlagOptions`
  (`db/lib/access-control.ts:89-96`, `:264-273`) and pass `ip: opts.ip ?? null` into the
  existing `logDataAccess` calls at `:151-158` and `:329-336`.
- Thread an optional `ip?: string | null` from routes through the repository caller of
  `grantProjectMembership`: `promoteOpportunity` (`db/repositories/project.repository.ts:227-239`)
  gains `ip?: string | null` and forwards it to both `grantProjectMembership` calls
  (`:317`, `:330`). `app/web-next/app/api/opportunities/[id]/promote/route.ts:107`
  passes `ip: resolveClientIdentity(request).ip` (add the import from
  `lib/client-identity.ts`).
- Route-owned direct `logDataAccess` call sites pass
  `ip: resolveClientIdentity(request).ip`:
  - `app/web-next/app/api/projects/[id]/transition-decision/route.ts:174`
  - `app/web-next/app/api/projects/[id]/conditions/route.ts:28`
  - `app/web-next/lib/kill-override-http.ts:92` (`listOverridesHandler` has `request`)
- Absent-IP behavior: `ip` is optional and stored as NULL. No throw and no warning, so
  CLI/library callers and existing tests keep working. Only the trusted normalized IP is
  ever stored (`resolveClientIdentity(request).ip`); untrusted requests store NULL, never
  a forwarding header. `setMnpiFlag` currently has no production route caller (tests
  only); the option is in place for its first route caller.
- Enumerated `logDataAccess` call sites left NULL (repository-layer writers without a
  `Request`; 19 sites): `venture-scorecard.repository.ts:313,362`,
  `compliance.repository.ts:117,274`, `kill-criteria.repository.ts:145,271`,
  `deal-structure-hypothesis.repository.ts:205,270`,
  `dimension-input.repository.ts:326,382,428`, `project.repository.ts:442`,
  `site-announcement.repository.ts:123`, `classification.repository.ts:218,292`,
  `project-industry.repository.ts:145,191`, `financing-plan.repository.ts:130,157`.
  Also NULL: `app/web-next/lib/pipeline.ts` automatic promotion (`:340`) and
  `app/web-next/lib/training/accounts.ts` (`:265`) — neither has a Request. Propagating
  an origin context through repository-layer writers is a follow-up; the finding's two
  named call sites and every route with a `Request` are populated here.

### 6. Compatibility summary

- `authenticate()` return type, status codes, error codes and messages: unchanged.
- `validateApiToken` / `validateSession` signatures and results: unchanged.
- `appendAudit` signature is backward compatible (new fields optional) and falls back
  to the legacy 5-column insert when the new columns are absent.
- `logDataAccess`, `grantProjectMembership`, `setMnpiFlag`, `promoteOpportunity` accept
  optional `ip`; existing callers unchanged.
- `AuthContext.requestContext` is optional; synthetic `AuthContext` literals keep
  working and skip refusal auditing when absent.
- `app.web-next/prisma/schema.prisma` is generated code, refreshed by
  `bun run db:prisma-sync`.

## Decisions

| # | Decision (exact files + functions) | Rationale / trade-off |
|---|---|---|
| D1 | Add nullable `ip`, `user_agent`, `route`, `detail`, `attempted_user_id` + partial index `idx_audit_log_attempted_user` to `audit_log` in `db/migrations/0234_audit_origin_context.sql` (`@reversible: true`, rollback drops index + columns). | Additive, no existing row rewritten; closing evidence gaps from finding #7. Dropping columns on rollback loses origin data written after migration; backup restore remains the official rollback (ADR-0014). |
| D2 | Do not add `outcome` or `request_id` columns (`audit_log`). | Action names already carry outcome; no request-id propagation exists to correlate, and a fresh id per request would defeat dedupe. |
| D3 | Extend `AuditEntry` + `appendAudit` (`db/lib/access-control.ts`) with optional `ip`, `userAgent`, `route`, `detail`, `attemptedUserId`; sanitize via `sanitizeAuditText(value, maxLen)`; accept `ip` only if `isIP()`; feature-detect columns once per `Database` via `WeakMap` and fall back to the 5-column INSERT when absent. | Backward compatible with all 24+ existing callers and the 8 unit tests that stub a 5-column `audit_log` table; strips control characters/newlines to prevent log injection; bounds field sizes. |
| D4 | `ANONYMOUS_ACTOR = "(anonymous)"` exported from `db/lib/access-control.ts`; pre-auth `login_failed` / `account_locked` and `auth_denied.unauthorized` rows use it as `actor`; attempted id only in sanitized `target` + `attempted_user_id`. | Removes spoofable actor attribution (finding #7). Admin `?actor=` filter updated to match `attempted_user_id` too, preserving the documented lookup. |
| D5 | `AuthenticateOptions.origin?: { ip, userAgent, route }`; `app/web-next/app/api/auth/login/route.ts` passes `resolveClientIdentity(request).ip`, `user-agent` and `"POST /api/auth/login"`. | Existing callers (tests, library) stay valid with NULL origin; trusted IP only, never `X-Forwarded-For` / `X-Real-IP`. |
| D6 | `AuthenticateOptions` callers other than the login route unchanged. | Only `app/web-next/app/api/auth/login/route.ts` calls `authenticate()` in application code (grep-verified); tests/scripts are optional-origin. |
| D7 | `AuthContext.requestContext?: AuthRequestContext` populated in `authenticate()` from `resolveClientIdentity(request)`, `request.method`, pathname (safe URL parse), and `User-Agent`. | Gives `requireAdmin`, `requireBusinessActor`, `humanOnlyDenied` the request metadata without changing signatures or 271 caller files. Optional keeps synthetic test contexts working. |
| D8 | New `app/web-next/lib/auth-refusal-audit.ts` (`recordAuthDenial`, `resetAuthRefusalAuditForTests`): action `auth_denied.<code>` for all 10 codes; actor `(anonymous)` for `unauthorized`, `auth.userId` for post-auth refusals; target = pathname; route/ip/userAgent columns; fixed-enum `detail`. | Satisfies finding #6; keeps `target` as the probed resource and never records query strings or credentials. |
| D9 | Dedupe key `${identityKey}|${routePrefix(path)}|${code}`, 60 s window, 5,000-key cap with expired sweep + oldest eviction, mark seen before insert; route prefix = first two path segments. | Bounds audit write amplification from anonymous route scanning; identity from trusted bucket (fail-closed when untrusted). |
| D10 | Audit writes wrapped in `try/catch`; failure logs structured JSON (`auth_refusal_audit_failed`) via `console.error` and the refusal response is returned unchanged. | Audit outage must not alter auth decisions/responses; failure stays observable instead of silently swallowed. |
| D11 | Add read-only `classifyApiTokenRejection(db, token, nowIso?)` to `db/lib/api-tokens.ts`; `validateApiToken` unchanged; gate records `unauthorized` with token rejection `detail`. | Reports revoked/expired/inactive/unknown/non-personal token state internally without an external oracle; valid-token path adds no query. |
| D12 | `app/web-next/app/api/admin/audit-log/route.ts` returns the five new fields additively and matches `actor` against `actor_user_id` OR `attempted_user_id`; `AuditLogRow` type gains optional fields; `AuditSection` UI unchanged. | Read API verification path for finding #7 without UI/layout/a11y churn. Existing five JSON keys unchanged for the console. |
| D13 | `logDataAccess.ip` populated via optional `ip` on `grantProjectMembership`, `setMnpiFlag`, `promoteOpportunity`, and direct route call sites (`transition-decision`, `conditions`, `kill-override-http`, `promote` route) using `resolveClientIdentity(request).ip`; absent = NULL; 19 repository-layer call sites remain NULL. | Covers every named finding call site and every `logDataAccess` call holding a `Request`; keeps CLI/library signatures untouched. |
| D14 | Prisma schema regenerated via `bun run db:prisma-sync`; `docs/architecture/db-schema.md` audit-log row/note updated; operations manual and security model wording updated. | Keeps schema documentation and generated ORM model in lockstep (ADR-0211). |

## Tests

### New unit tests

1. `tests/unit/migration-0234-audit-origin-context.test.ts`
   - Header declares `@version`, `@reversible: true`, and a rollback block containing
     `DROP INDEX IF EXISTS idx_audit_log_attempted_user` and five `DROP COLUMN`
     statements for `ip`, `user_agent`, `route`, `detail`, `attempted_user_id`.
   - On an in-memory DB with the old 5-column `audit_log` shape plus one pre-existing
     row: applying the migration statements adds all five columns (all nullable),
     preserves the old row (new columns NULL), accepts a 9-column insert, creates the
     partial index, and leaves `audit_log_no_delete` / `audit_log_no_update` triggers
     effective; running the rollback drops the index and all five columns and preserves
     the remaining row columns.
   - Optional integration: `runMigrations` on a fresh temp DB reports migration 0234
     applied and `PRAGMA foreign_key_check` is empty.

2. `tests/unit/auth-refusal-audit.test.ts`
   - Each of the 10 codes writes exactly one `auth_denied.<code>` row through the real
     gate/helpers: missing session (`unauthorized`, `detail = no_credentials`), malformed
     cookie (`invalid_session`), bearer read-scope POST (`insufficient_scope`), cookie
     mutation with foreign `Origin` (`csrf_rejected`), missing CSRF cookie
     (`csrf_missing`), mismatched CSRF header (`csrf_token_mismatch`), session with
     `must_change_password` (`must_change_password`), bearer/agent on `humanOnlyDenied`
     (`human_only`), non-admin on `requireAdmin` (`admin_required`), admin on
     `requireBusinessActor` (`role_forbidden`), viewer write (`role_required`).
   - Actor rule: `unauthorized` actor is `(anonymous)`; the nine post-auth codes actor
     is the authenticated `userId`; `target` is the pathname (query string excluded),
     `route` is `"<METHOD> <path>"`, `userAgent` stored, trusted `ip` stored only with
     edge headers (`CO_NEWBIZ_TRUST_PROXY_HEADERS=cloudflare` + edge secret helper, as
     in `tests/unit/web-assessment-remediation.test.ts`).
   - No secrets: send distinctive cookie / CSRF / bearer token / password markers; assert
     no text column of any `audit_log` row contains them.
   - Dedupe/throttle: two identical refusals within 60 s → 1 row; different code or
     route prefix → separate rows; same key after `nowMs` beyond window → second row;
     key map past 5,000 evicts oldest; `resetAuthRefusalAuditForTests()` clears state
     (used in `beforeEach`).
   - Failure path: create a `BEFORE INSERT ON audit_log WHEN NEW.action LIKE
     'auth_denied.%'` trigger that aborts; refusal still returns the same 401/403 body,
     and a captured `console.error` contains `event: "auth_refusal_audit_failed"` with
     no token/cookie/header value.
   - Invalid bearer tokens: valid token → revoked (`token_revoked`), expired
     (`token_expired`), disabled account (`token_inactive_account`), random unknown
     (`token_unknown`), OAuth-kind token (`token_not_personal`); each response is the
     identical `401 unauthorized` envelope, and each row carries the rejection code in
     `detail` with actor `(anonymous)`.

3. `tests/unit/auth-audit-origin.test.ts`
   - `appendAudit` with all origin fields on a migrated schema writes 9 columns; UA and
     route with `\r\n`, control chars and > 256 chars are stored as one line within the
     cap; invalid `ip` (e.g. `"not-an-ip"`, `"1.2.3.4, 5.6.7.8"`) is stored NULL;
     omitted origin fields are NULL.
   - Legacy fallback: a stub 5-column `audit_log` table still accepts `appendAudit` with
     origin fields (legacy INSERT path).
   - `authenticate()` (accounts) without `origin`: failure rows use actor
     `(anonymous)`, target/attempted_user_id sanitized attempted id, origin columns
     NULL; `login` success row actor is the verified user id; a payload like
     `attacker\r\nFAKE: actor=admin` and `<script>` is stored only in sanitized
     `target`/`attempted_user_id` (no newline, cap 128), never in `actor_user_id`;
     `detail` distinguishes `unknown_user`, `wrong_password`, `account_locked`
     (`lockout_threshold`), `account_disabled`, `account_pending`.
   - With `origin: { ip, userAgent, route: "POST /api/auth/login" }`: every
     `login_failed`, `account_locked` and `login` row carries those values.

4. `tests/unit/login-audit-origin.test.ts` (route-level)
   - `POST /api/auth/login` through the real route with declared Cloudflare edge headers
     (`cf-connecting-ip: 203.0.113.10`, custom `User-Agent`, spoofed
     `x-forwarded-for: 198.51.100.9`): failed and successful rows carry
     `ip = 203.0.113.10` (not the XFF value), the UA, and
     `route = "POST /api/auth/login"`; failed rows actor `(anonymous)`, attempted id in
     `target`/`attempted_user_id`.
   - Without trusted edge config/secret: `ip` is NULL (no attacker header recorded);
     `route`/`user_agent` still recorded.
   - Login responses (401 `invalid_credentials`, 403 `disabled`/`pending_approval` with
     correct password, 200 success) are unchanged.

5. `tests/unit/data-access-log-ip.test.ts`
   - `grantProjectMembership` with `ip` writes `data_access_log.ip`; without `ip` writes
     NULL.
   - `setMnpiFlag` with `ip` writes `data_access_log.ip`; without `ip` writes NULL.
   - Route-level handlers with a trusted edge `Request` (`POST /api/opportunities/:id/promote`
     or repository with `ip`, `GET /api/projects/:id/conditions`, `kill-override-http`
     list handler) write the trusted IP; spoofed `x-forwarded-for` is ignored; untrusted
     request writes NULL.
   - `app/web-next/lib/api.ts` / admin audit-log route: response includes nullable
     `ip`, `user_agent`, `route`, `detail`, `attempted_user_id`; `?actor=<attempted-id>`
     matches a failed-login row whose `actor_user_id` is `(anonymous)`; `?action=`
     prefix filter and `limit`/`before` still work.

### Existing tests — explicit expectation updates

| File | Change required |
|---|---|
| `tests/unit/security.test.ts` (lines ~565-570 and ~666-672 `failedCount` helpers, and comments in the login-audit tests) | Query `attempted_user_id = ?` (or `target = ?`) instead of `actor_user_id = ? AND target = ?` for `login_failed` / `account_locked` rows; keep `login` success assertions on `actor_user_id = 'aud2-plain'` unchanged. |
| `tests/unit/web-assessment-remediation.test.ts` (FIND-0040 tests, lines ~565-586) | Replace `actor_user_id = ?` checks for `login_failed` with `attempted_user_id = ?` (or `target = ?`). |
| `tests/unit/admin-users-master-crud.test.ts` (lines ~228-250) | Expect `actor_user_id === "(anonymous)"`, `target`/`attempted_user_id === attempted id`; the `?actor=` filter assertion now exercises the attempted-id branch. |

Unchanged by design: `tests/unit/business-actor-guard.test.ts` (synthetic
`AuthContext` has no `requestContext` → no audit side effects),
`tests/unit/login-throttle.test.ts` (429 writes no audit row), `tests/unit/api.test.ts`
(audit readable / no DELETE), and the eight tests that stub a 5-column `audit_log`
table (`backfill-localized-source`, `s1-source-domains-runtime`,
`localization-request-workflow`, `localization-budget-policy`,
`align-existing-projects`, `s1-search-assist`, `restore-capability-levels`,
`localize-backfill`) — the `appendAudit` legacy fallback keeps them green. Add one
dedicated fallback case in `auth-audit-origin.test.ts` rather than editing all eight.

## Verification

- Targeted suites:
  `bun test tests/unit/migration-0234-audit-origin-context.test.ts tests/unit/auth-refusal-audit.test.ts tests/unit/auth-audit-origin.test.ts tests/unit/login-audit-origin.test.ts tests/unit/data-access-log-ip.test.ts tests/unit/security.test.ts tests/unit/web-assessment-remediation.test.ts tests/unit/admin-users-master-crud.test.ts tests/unit/business-actor-guard.test.ts tests/unit/login-throttle.test.ts tests/unit/api.test.ts tests/unit/prisma-schema-structure.test.ts`
- Full unit suite via `bun run test:unit`.
- Migration: apply 0234 on a temp DB (covered by the migration test) and run
  `bun run db:prisma-check` after `bun run db:prisma-sync` to confirm the generated
  Prisma schema matches the migrated schema.
- Functional check of finding #6: anonymous `GET /api/admin/audit-log` returns the
  unchanged `401 unauthorized`; as admin, `GET /api/admin/audit-log?action=auth_denied.unauthorized`
  shows one row with `target = /api/admin/audit-log`,
  `route = "GET /api/admin/audit-log"`, `detail = no_credentials`, `actor_user_id =
  "(anonymous)"`, and trusted `ip` / `user_agent` when the edge is configured. Repeating
  the same anonymous request within 60 s adds no second row for the same
  identity/prefix/code.
- Functional check of finding #7: anonymous `POST /api/auth/login` with a nonexistent id
  (including `' OR '1'='1` or `<script>alert(1)</script>`) and a custom User-Agent;
  as admin `GET /api/admin/audit-log?action=login_failed&actor=<attempted-id>` returns
  the row with `actor_user_id = "(anonymous)"`, `attempted_user_id` = sanitized id,
  `target` = sanitized id, `ip` = trusted origin (or NULL when untrusted),
  `user_agent`, `route = "POST /api/auth/login"`, `detail = unknown_user`; no password
  or credential value appears in any column.
- Data-access check: with trusted edge headers, a route that grants membership or reads
  conditions writes a non-NULL `data_access_log.ip` equal to the trusted IP; without
  trust it stays NULL.
- Append-only invariants: `DELETE`/`UPDATE` on `audit_log` still abort via triggers
  (`tests/unit/security.test.ts` §7-7).

## Accessibility and preview verification

Backend-only change — explicit exemption:

- No React component, page, layout, design token, CSS, icon or i18n message catalog is
  added or changed. `AuditSection` / `useAdminData` keep rendering the existing five
  columns; new API fields are additive JSON and are not displayed. There is no visual,
  keyboard, focus-order, contrast, screen-reader or responsive change to verify, so
  `bun run design:lint`, preview screenshots, axe/WCAG scans and token-usage lint are
  not applicable to this row.
- The only UI-visible side effect is text content in two existing table cells for
  failed-login rows (actor `(anonymous)`, sanitized target); no markup, class or layout
  changes. Error envelopes (401/403 JSON bodies and messages) are byte-for-byte
  unchanged, so error announcement behavior is unchanged.
- If a later row renders `ip`, `user_agent`, `route`, `detail` or `attempted_user_id`
  in the admin audit table, that row must reopen as a UI change with column-width,
  table accessibility and i18n catalog verification.

## Out of scope

- **Dev-server findings (#1–#4, #8)** — accepted risk / owner decision (2026-12-21),
  outside code scope.
- **Seven `app:6636` findings assigned to `co-security`** — out of scope for co-newbiz.
- **Route-specific inline refusals outside the central 10 branches** — e.g.
  `promote/route.ts` role checks, `lib/review/http.ts`, `proposals/[id]/confirm/route.ts`,
  `gate-integrity.ts` `bearerPresent` branch and `requireHumanRoleGrant`'s
  `human_role_required`, and other route-local `forbidden(...)` returns — are not
  audited by this design. Centralizing them through `auth-refusal-audit.ts` is a
  follow-up.
- **Tamper-evident `audit_log` (hash chain / HMAC / external WORM export)** — finding #7
  suggestion; append-only triggers (ADR-0012, FR-SEC-07) remain the control. Separate
  design/ADR.
- **`login_failed_unknown` or aggregate spray-counter actions** — each failed login is
  already audited under the existing login throttle (10 failures / 15 min per identity);
  no new throttled aggregate action is added here.
- **`request_id` propagation** — no request-id mechanism exists; deferred with the
  `request_id` column decision.
- **Origin IP on the 19 repository-layer `logDataAccess` call sites / pipeline and
  training grants** — remain NULL (optional `ip`), follow-up propagation.
- **Retention policy changes for `audit_log`** — `audit_log` stays append-only evidence
  and excluded from automated retention; the new nullable columns do not alter that.
- **UI rendering of the new audit columns** — API-only exposure in this row.
- **Data model / behavior for malformed login JSON 400 responses or register route
  refusals** — not audited here; the login route's 400 path and throttle 429 path keep
  their current no-audit behavior (the 429 path is pinned by `login-throttle.test.ts`).
