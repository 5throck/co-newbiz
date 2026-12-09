# Web Assessment Remediation — trusted identity, lockout, ceilings, headers

- **Status**: implemented
- **Date**: 2026-12-08
- **Ticket**: T-20261208-006 (co-security delegation; authorization AUTH-2026-CO-NEWBIZ-2, 2026-12-07 → 2026-12-21)
- **Scope**: co-newbiz Next.js web application (`app/web-next`), public/unauthenticated surfaces

## Context

The ticket enumerates six remediation classes for ten assessment findings (4 Medium, 6 Low). Finding locations and evidence live only in the assessment service (engagement `37ff0dbe`) and were deliberately not reproduced in the ticket. This design therefore maps each class onto the code that implements the affected surface; it does not claim a per-finding fix. Findings close only against a passing co-security retest.

## Decisions by class

### 1. Trusted client identity for rate limiting and lockout

New `app/web-next/lib/client-identity.ts` is the single resolver. It returns `CF-Connecting-IP` only when `CO_NEWBIZ_TRUST_PROXY_HEADERS=cloudflare`; otherwise it returns one shared `untrusted-direct` bucket. `X-Forwarded-For` and `X-Real-IP` are never consulted. IPv6 callers bucket per /64 (`lib/ip.ts`, split out of `lib/mcp/request-meta.ts` to avoid an import cycle).

Deployment precondition (documented in `docs/runbooks/deployment.md` §8 and its Korean counterpart): the production origin is published only on `127.0.0.1:7749` and reached only through the Cloudflare tunnel, which authors the header. If the origin is ever exposed directly the variable must be removed.

Applied to:
- login throttle (`lib/login-throttle.ts` → `trustedLoginAddress`)
- self-registration throttle (`lib/register-rate-limit.ts` → `trustedClientAddress`)
- OAuth dynamic client registration (`lib/mcp/request-meta.ts` → `clientIp`)
- share-link lookup (`app/api/share/[token]/route.ts`, new limiter)

### 2. Non-abusive, non-disclosing account lockout

`db/lib/accounts.ts` still records `failed_attempts`/`locked_until` and the `account_locked` audit row, but a **correct password always authenticates** and every credential failure returns the same `invalid_credentials` result. Consequences:
- an unauthenticated attacker who knows only a user id cannot deny the owner service by burning the counter (DoS resistance);
- no caller learns the lock state or an unlock time (the old route returned HTTP 423 with `Locked until <timestamp>`).

The login route no longer emits 423 or any `lockedUntil` field. Pending/disabled accounts keep their distinct administrative codes (unchanged behaviour; not a lockout disclosure).

### 3. Request-size, concurrency and read-timeout ceilings

New `app/web-next/lib/public-route-guards.ts`:
- `readJsonBodyWithinLimits`: declared Content-Length cap (413) → timed body read (408) → byte cap (413) → JSON parse (400);
- `tryAcquireSlot`: per-identity and global in-flight caps, bounded map with an overflow bucket, released in `finally`.

**Reachability of the 408 (corrected by T-20261208-011).** The 5 s read timeout can only fire once the runtime hands the handler a body to read. Next's middleware materialises the request body **before** the Route Handler runs, so against a stalled client the timer never starts and the 408 does not bound the upload. What bounds a stalled body is the HTTP layer beneath the handler, measured on 2026-12-09: the origin sends nothing for the whole stall and returns a bare `400` the moment the client half-closes; through the Cloudflare edge a fully stalled body is reset at ~15 s (no HTTP status), while a 1-byte/s drip was still held with no answer at 150 s. The guard still bounds a delivered-but-trickling read and remains the correct ceiling for the byte caps that run inside the handler. Bounds, reproduction steps, and the probe (`scripts/co-newbiz/body-timeout-probe.ts`) are in `docs/runbooks/deployment.md` §8.

Wired into login (64 KiB, 5 s, 8/identity), self-registration (same), OAuth dynamic registration (same; rate limits already existed), and share-link lookup (concurrency only). OAuth `readForm` (token/revoke) now enforces the same size and read timeout.

### 4. Input type and encoding validation returns 4xx

- login/register: non-string or overlong `userId`/`password`, non-string `displayName`, non-object JSON → 400; oversize → 413; malformed JSON → 400. Previously `body.userId.trim()` on a number threw a 500.
- OAuth registration: malformed `Host` is contained by `safePublicHost` (no `new URL` throw), and the JSON body read is bounded (400/413).
- share lookup: the token must match the ULID alphabet/length before the query; unknown/revoked/expired and malformed tokens share one not-found shape. A corrupt stored payload is contained (logged, not-found) instead of a 500.

### 5. Security response-header baseline

New `app/web-next/lib/security-headers.ts`, registered by `next.config.ts` for `/:path*`:
- `Content-Security-Policy` with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `default-src 'self'`;
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`;
- `Strict-Transport-Security: max-age=63072000; includeSubDomains`;
- `Permissions-Policy`.

The previous OAuth-only hardened block is replaced by this global baseline (same frame-ancestors/referrer values, now on every route).

### 6. Framework version and internal hostname disclosure

`poweredByHeader: false` removes `X-Powered-By: Next.js`. Public-route error paths no longer echo raw exception text (register messages are allowlisted; errors do not include SQLite paths or hostnames). The share route never returns a 500 for caller input.

## Risk acceptances (recorded, not silent)

| Item | Rationale |
|---|---|
| In-memory limiters reset on process restart and are per-instance | Single production container today; durable-store swap remains the §13 follow-up. A restart widens one window — accepted, unchanged from DEC-20261111-02. |
| CSP allows `'unsafe-inline'` for scripts/styles | Next.js emits inline bootstrap without a nonce; a nonce needs middleware + dynamic rendering. Accepted with the locking directives above. Development additionally allows `'unsafe-eval'`. |
| Soft lockout (correct password still authenticates) | Hard account lockout is itself a DoS primitive against a known account. Distributed brute force remains bounded by the per-identity failure throttle (10/15 min) plus connection concurrency. |
| HSTS without `preload` | Preload submission is an owner/ops decision outside this ticket. |
| Share limiter answers `200 {found:false, access:"throttled"}` | Preserves the dead-link indistinguishability contract; a throttled caller cannot tell a rate limit from a missing link. |
| Pending/disabled login returns distinct 403 codes | Administrative state, not credential/lockout state; changing it would alter the documented API and UI flows. Recorded as residual. |
| OAuth register concurrency slot released after body parse | The unbounded work is the body read; the DB insert stays under the 20/hour per-identity and 200/hour global ceilings. |
| 408 guard does not bound a fully stalled body | Next materialises the body before handler dispatch, so the timer cannot start against a stalled client. The HTTP layer bounds it instead: origin bare 400 on half-close; edge ECONNRESET at ~15 s on a fully stalled body, no visible bound on a 1-byte/s drip past 150 s (measured 2026-12-09). A socket-level bound in front of Next is a separate decision (T-20261208-011), not silently assumed here. |

## Tests

`tests/unit/web-assessment-remediation.test.ts` (new): identity spoofing (two XFF values, same CF client), fail-closed untrusted mode, IPv6 /64, size/timeout/concurrency ceilings, header baseline, `poweredByHeader: false`, login malformed-input 4xx and uniform non-disclosing 401 with correct-password DoS resistance, register malformed input, share token validation + limiter, OAuth malformed body/Host/oversize.

Updated: `tests/unit/login-throttle.test.ts` (trusted identity + spoof regression), `tests/unit/register-rate-limit.test.ts`, `tests/unit/security.test.ts` (soft-lockout semantics), `tests/unit/mcp-oauth.test.ts` (identity keying under the trust flag).

## Residual / not fixable from the ticket alone

Finding-level locations and evidence are in the assessment service. This change implements the six requested classes but does not assert that any specific FIND-00xx is closed. co-security must run the retest engagement; the ticket stays `waiting` until that retest passes.
