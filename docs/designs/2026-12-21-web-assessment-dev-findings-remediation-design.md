---
lang: en
date: 2026-12-21
status: implemented
owner: security-engineer
spec: 2026-12-21-web-assessment-dev-findings-remediation-design
---

# Web Assessment Dev Findings Remediation

Security assessment report v1 (engagement `ac57a678-db76-4f31-b2cb-85d593172618`, target
`https://dev-newbiz.bizknights.org/`, fetched 2026-12-21) left five unresolved findings. This
design closes the three code findings (FIND-0038, FIND-0040, FIND-0041) with minimal,
backward-compatible changes and records the two dev-server findings (FIND-0039, FIND-0042) as
accepted risk outside code scope.

## Problem

1. **FIND-0038 (Low) — malformed session cookie throws 500.** `readCookie()` in
   `app/web-next/lib/auth.ts` (~lines 66-73) calls `decodeURIComponent()` without a guard. A
   malformed cookie such as `co_newbiz_session=%ZZ` or `%` throws an unhandled `URIError`, so any
   route handler that calls `authenticate()` (e.g. `GET /api/auth/me`) returns HTTP 500 with an
   empty body instead of the normal 401 JSON envelope. The same helper reads the CSRF cookie.
2. **FIND-0040 (Low) — anonymous account-status oracle.** `POST /api/auth/login`
   (`app/web-next/app/api/auth/login/route.ts` ~lines 64-75) returns `403 disabled` /
   `403 pending_approval` ("Login refused.") for disabled/pending accounts versus
   `401 invalid_credentials` for wrong password or unknown user. `authenticate()` in
   `db/lib/accounts.ts` (~lines 185-246) checks `status` (lines 204-211) BEFORE
   `verifyPasswordSafe` (line 213), so an unauthenticated caller can enumerate account existence
   and administrative state without knowing the password.
3. **FIND-0041 (Low) — non-transactional audit and silently swallowed audit failures.**
   `createUser` (`db/lib/accounts.ts` ~105-122), `approveUser` (~153-160), `issueApiToken`
   (`db/lib/api-tokens.ts` ~86-90) and `revokeApiToken` (~169-176) commit their state mutation
   before `appendAudit`; if the audit insert fails, the state change remains and is unaudited.
   `validateApiToken` (`db/lib/api-tokens.ts` ~141-157) wraps the `last_used_at` housekeeping
   update and the `api_token_use` audit append in `try { ... } catch { /* ... */ }`, silently
   discarding failures.
4. **FIND-0039 (High) and FIND-0042 (High) — Next.js dev server endpoints publicly reachable.**
   `/_next/mcp` and `POST /__nextjs_restart_dev` are reachable without authentication on the
   temporary dev deployment. On 2026-12-21 the project owner decided the dev server will be used
   temporarily as-is. These are accepted risk and out of code scope (see Out of scope).

## Design

### FIND-0038 — tolerant cookie parsing (`app/web-next/lib/auth.ts`)

Make `readCookie()` in `app/web-next/lib/auth.ts` tolerate malformed percent-encoding: wrap the
`decodeURIComponent(rest.join("="))` call in `try/catch` and return `undefined` on failure. A
malformed cookie value is then treated exactly like an absent cookie — the caller sees no
session (or no CSRF token) and follows the existing unauthenticated / `csrf_missing` path with
its normal 4xx JSON envelope. No route handler changes are needed.

Because both the session cookie read (line 129) and the CSRF cookie read (line 179) go through
the same `readCookie()` helper, fixing the helper covers both: a malformed session cookie yields
`401 unauthorized` JSON from `authenticate()`, and a malformed CSRF cookie on a cookie-authenticated
mutation yields `403 csrf_missing` JSON rather than a 500. For consistency, apply the same
`try/catch` guard to the client-side `readCookie()` in `app/web-next/lib/api.ts` (~lines 45-48),
returning `null` when decoding fails so a malformed CSRF cookie is omitted rather than throwing
in the browser. `app/web-next/lib/request-locale.ts` already catches decode failures and is left
unchanged.

### FIND-0040 — verify password before disclosing account status

Change `authenticate()` in `db/lib/accounts.ts` so the password is verified before any
administrative status (`pending` / `disabled`) is revealed:

- Look up the account row. If no row exists, perform a fixed dummy PBKDF2 verification
  (`verifyPasswordSafe` against a constant, non-secret stored-hash fixture) so unknown-user
  and existing-user failures take the same password-hashing time, then audit `login_failed` and
  return `{ ok: false, reason: "invalid_credentials" }`.
- If the row exists, run `verifyPasswordSafe(opts.password, row)` for every status (active,
  pending, disabled) — never short-circuit on status.
- If the password is wrong: audit `login_failed`, return `invalid_credentials`. For active
  accounts keep the existing failure-counter / lockout-window bookkeeping unchanged
  (T-20261208-006 class 2: correct password still authenticates during the window; all failure
  responses uniform). For pending/disabled accounts a wrong password also returns
  `invalid_credentials` and audits `login_failed`; do not disclose status.
- Only when the password is CORRECT:
  - `status === "disabled"` → audit `login_failed`, return `{ ok: false, reason: "disabled" }`.
  - `status === "pending"` → audit `login_failed`, return `{ ok: false, reason: "pending_approval" }`.
  - active → existing success path unchanged (clear failure slate, issue session, audit `login`).

`app/web-next/app/api/auth/login/route.ts` keeps its response mapping: `disabled` /
`pending_approval` still return `403 <reason>` "Login refused." and everything else returns
`401 invalid_credentials` "Invalid credentials." Only the comment at lines 64-75 is updated to
state that the administrative statuses are returned only after the password has been verified.
The failure throttle (`recordLoginFailure`) is recorded on every failure branch as today.

The existing T-20261208-006 class 2 invariant is preserved: a pending account with the CORRECT
password still yields `{ok:false, reason:"pending_approval"}`, a disabled account with the
CORRECT password still yields `{ok:false, reason:"disabled"}`, and every wrong-password failure
(or wrong password on a pending/disabled account) yields uniform `invalid_credentials`.

**Timing.** All three paths (unknown user, existing account with wrong password, existing
non-active account with correct password) perform exactly one PBKDF2 verification of the
submitted password. The status and failure-counter branches after verification are cheap
in-memory / SQLite operations; no status-dependent early return occurs before hashing. The
dummy-hash verify for unknown users closes the pre-existing existence timing gap as part of this
change.

### FIND-0041 — atomic state + audit, observable best-effort use auditing

Wrap each state mutation and its `appendAudit` call in `db.transaction(() => { ... })()` (the
pattern already used in `db/lib/access-control.ts` `grantProjectMembership` ~124-159 and in
`changePassword` / `resetPassword` in `db/lib/accounts.ts`). An audit failure throws and rolls
back the state change, so an unaudited change cannot commit:

- `db/lib/accounts.ts` `createUser()` (~105-122): INSERT `app_user` + `appendAudit(account_create)`
  in one transaction. Password hashing stays before the transaction (the callback is synchronous).
- `db/lib/accounts.ts` `approveUser()` (~153-160): UPDATE `app_user` + changes check +
  `appendAudit(account_approve)` in one transaction; throwing when `changes === 0` rolls back.
- `db/lib/api-tokens.ts` `issueApiToken()` (~86-90): INSERT `api_token` + `appendAudit(api_token_issue)`
  in one transaction; return `{ token, id }` after commit.
- `db/lib/api-tokens.ts` `revokeApiToken()` (~169-176): UPDATE `api_token` + conditional
  `appendAudit(api_token_revoke)` in one transaction; return `changes > 0`.

For `db/lib/api-tokens.ts` `validateApiToken()` (~141-157): keep best-effort availability —
authentication must never fail because housekeeping or use-audit writing failed (read-only
replica or similar). Inside the `try` block, wrap the `last_used_at` / grace-expiry UPDATE and
the conditional `api_token_use` `appendAudit` in a single `db.transaction(() => { ... })()` so a
failed audit also rolls back the timestamp update (the throttled audit is retried on the next
use instead of being suppressed by a stamped `last_used_at`). Replace the silent
`catch { /* ... */ }` with a structured error log:

```ts
} catch (err) {
  console.error(
    JSON.stringify({
      event: "api_token_housekeeping_failed",
      tokenId: row.token_id,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
}
```

The log carries the ULID `token_id` (already the audit target identifier) and the error message
only — never the plaintext bearer token or its hash. The per-hour audit throttle
(`USE_AUDIT_INTERVAL_MS` = 60 minutes, one `api_token_use` row per token per hour) remains
unchanged as designed.

### Tests

- `tests/unit/security.test.ts` (or `tests/unit/web-assessment-remediation.test.ts` for the
  route-level check):
  - Malformed `co_newbiz_session` cookie values (`%ZZ`, `%`, trailing `%E0%A4%A`) on
    `GET /api/auth/me` and direct `authenticate()` return the normal `401` JSON
    (`code: "unauthorized"`), never throw and never return 500/empty body.
  - Malformed `co_newbiz_csrf` cookie on a cookie-authenticated mutation returns `403`
    `csrf_missing` JSON, not 500.
- Login oracle tests (`security.test.ts` / `web-assessment-remediation.test.ts`):
  - Disabled account with WRONG password → `authenticate()` returns `{ok:false,
    reason:"invalid_credentials"}` and `POST /api/auth/login` returns `401 invalid_credentials`.
  - Pending account with WRONG password → same `401 invalid_credentials`.
  - Disabled/pending account with CORRECT password unchanged (`403 disabled` /
    `403 pending_approval`; library reasons `disabled` / `pending_approval` — existing tests
    at `security.test.ts` ~420-440 and ~600-640 stay green).
  - Wrong-password on active, unknown user, and lockout window all remain uniform
    `invalid_credentials`; add an assertion that a wrong password on a pending/disabled account
    does not change that account's status and is audited `login_failed`.
- Audit-failure rollback tests (`tests/unit/security.test.ts`, `tests/unit/api-tokens.test.ts`):
  - For each of `createUser`, `approveUser`, `issueApiToken`, `revokeApiToken`: install a
    temporary SQLite trigger on `audit_log` that raises `ABORT` for the relevant action, expect
    the function to throw, and assert the state did not commit (no new `app_user`/`api_token`
    row or status/revoked_at unchanged); drop the trigger afterwards.
  - `validateApiToken`: force an audit insert failure (temporary trigger) and assert it still
    returns a valid token and completes the request; capture `console.error` and assert the
    `api_token_housekeeping_failed` event is logged without the plaintext token or its hash;
    assert `last_used_at` rolled back with the failed audit and the hourly throttle still emits
    at most one `api_token_use` row per token per hour when audit succeeds.
  - Existing suites `tests/unit/security.test.ts`, `tests/unit/api-tokens.test.ts`,
    `tests/unit/web-assessment-remediation.test.ts`,
    `tests/unit/login-form-hardening.test.ts` must pass unchanged.

## Decisions

1. **FIND-0038 — fixed in the shared helper, malformed cookie = absent cookie.**
   Files/functions: `app/web-next/lib/auth.ts` `readCookie()`; defensive alignment in
   `app/web-next/lib/api.ts` `readCookie()`. Rationale: one guard covers session and CSRF cookie
   reads; treating an undecodable cookie as absent preserves the existing 401/403 envelope
   contract and avoids inventing a new error code. Rejected: returning 400 from each route
   (spreads handling, changes contract) and returning the raw undecoded value (could match no
   session hash anyway, but decoding garbage is unnecessary).
2. **FIND-0040 — verify password first, disclose administrative status only on correct password.**
   Files/functions: `db/lib/accounts.ts` `authenticate()`; comment update in
   `app/web-next/app/api/auth/login/route.ts` `POST`. Rationale: removes the anonymous
   enumeration oracle while preserving the legitimate UX message for a user who actually knows
   the password ("pending approval" / "disabled" are actionable for the account owner). Add a
   dummy PBKDF2 verify for unknown users so timing does not leak existence or status.
   Rejected alternatives: (a) fully uniform `401 invalid_credentials` for disabled/pending too —
   fully closes the oracle but breaks the legitimate pending/disabled UX and the existing
   library-contract tests; (b) keeping status-first with a generic 401 message — still leaks
   status via timing and audit side effects; (c) status-first with constant-time padding — more
   code for the same oracle. Chosen: verify-first.
3. **FIND-0041 — transactional state+audit; observable best-effort use auditing.**
   Files/functions: `db/lib/accounts.ts` `createUser()`, `approveUser()`;
   `db/lib/api-tokens.ts` `issueApiToken()`, `revokeApiToken()`, `validateApiToken()`.
   Rationale: state+audit must be atomic per FR-SEC-07 append-only audit trail intent; an audit
   failure must not leave an unaudited change. For `validateApiToken`, authentication availability
   wins (best-effort, as documented), but failure is made observable via a structured
   `console.error` JSON line (`event: "api_token_housekeeping_failed"`, `tokenId`, `error`), never
   logging token secrets, and the housekeeping update + audit stay together so the hourly throttle
   cannot suppress a retried audit. The 1/hour throttle (`USE_AUDIT_INTERVAL_MS`) stays as designed.

## Verification

- Run `bun test tests/unit/security.test.ts tests/unit/api-tokens.test.ts tests/unit/web-assessment-remediation.test.ts tests/unit/login-form-hardening.test.ts`.
- Confirm the new malformed-cookie test returns `401` JSON with empty-free body and no thrown
  exception.
- Confirm login with wrong password on disabled/pending accounts returns `401 invalid_credentials`
  and that correct-password disabled/pending behavior is unchanged.
- Confirm temporary-trigger audit-failure tests show rollback for the four mutation functions.
- Confirm `validateApiToken` still authenticates on audit failure and logs the structured event
  without secret material.
- Run `bun run typecheck:baseline` / web `tsc` and audit gates required by `/sync`.

## Accessibility and preview verification

- **Accessibility**: exempt — backend/security-only change; no user-facing UI change.
- **Preview verification**: exempt — no UI change.

## Out of scope (accepted risk)

- **FIND-0039 (High) and FIND-0042 (High) — Next.js dev server endpoints publicly reachable**
  (`/_next/mcp`, `POST /__nextjs_restart_dev`). The project owner decided on 2026-12-21 that the
  dev server will be used temporarily as-is. Accepted risk, owner: project owner; no code change
  in this design. **Closure requirement:** the exposure must be closed when the temporary
  dev-server usage ends — deploy the production build (`next build` + `next start`, which does
  not serve dev-only endpoints) and/or restrict access to the dev host at the network/edge layer.
  Re-test: unauthenticated `GET /_next/mcp` and `POST /__nextjs_restart_dev` must not be
  reachable on the production surface.
- **Closure update (2026-12-22)**: the Cloudflare tunnel `biznights-tunnel` now returns 404
  for `^/(__nextjs|_next/mcp|_next/static/.*\.map$)` on `dev-newbiz.bizknights.org` (ingress
  rule inserted before the origin rule; all other 13 rules preserved). Unauthenticated re-tests
  returned 404 for `/__nextjs_server_status`, `/__nextjs_restart_dev`, `/_next/mcp`,
  `/__nextjs_source-map`, `/__nextjs_original-stack-frame` and `*.js.map`, while `/`,
  `/api/health` (dev) and `/_next/static/chunks/*.js` stayed 200, and
  `https://newbiz.bizknights.org/api/health` stayed 200. Residual: dev-mode RSC payload path
  disclosure (#8) and `/_next/static/development/*` manifests remain reachable because they
  are inherent to `next dev`; full closure still requires a production build (`next build` +
  `next start`) or network isolation/VPN in front of the origin. Recorded in DEC-20261222-02;
  the edge change is reversible via the saved pre-change tunnel configuration backup.
- No schema, migration, or database change is introduced. Finding closure is declared only after
  a passing retest.
