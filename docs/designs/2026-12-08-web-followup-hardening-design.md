# Web Follow-up Hardening — authenticated edge identity, malformed-path 4xx, error-response headers

- **Status**: implemented
- **Date**: 2026-12-08
- **Ticket**: T-20261208-007 (co-security delegation; authorization `AUTH-2026-CO-NEWBIZ-2`, valid to 2026-12-21)
- **Scope**: co-newbiz Next.js web application (`app/web-next`), public/unauthenticated surfaces and the error-response path
- **Follow-up to**: `2026-12-08-web-assessment-remediation-design.md` (T-20261208-006)

## Context

The co-security retest on 2026-12-08 verified five of the prior findings fixed and left three open. Finding locations and evidence remain in the assessment service (engagement `37ff0dbe`, retest `f43702dc-…`) and are deliberately not reproduced here. This design maps each remaining item onto the code that owns the affected surface; findings close only against a passing retest.

The three items:

1. the trusted-edge header was honoured on presence alone, so a forged `CF-Connecting-IP` still minted a fresh rate-limit/lockout bucket;
2. a malformed percent-encoding on a public dynamic route produced a 5xx;
3. error responses carried none of the security-header baseline.

## Decisions

### 1. Authenticated trusted edge (edge-injected shared secret)

`app/web-next/lib/client-identity.ts` now requires **two** conditions before it honours `CF-Connecting-IP`:

1. `CO_NEWBIZ_TRUST_PROXY_HEADERS=cloudflare`; and
2. the request carries `X-Co-Newbiz-Edge` equal to `CO_NEWBIZ_EDGE_SECRET`, compared with `crypto.timingSafeEqual` (length mismatch is a non-match).

A Cloudflare Transform Rule on the zone adds that header to every proxied request. The value is a deployment secret, never in git; `.env.sample` documents generation with `openssl rand -hex 32`.

**Fail-closed target.** If the trust flag is unset, the secret is unconfigured, the header is missing, or the value differs, `resolveClientIdentity` returns the single `untrusted-direct` bucket. A forged header cannot obtain a fresh bucket. The trade-off is that legitimate callers are throttled together until the precondition is met — the limit still holds. A one-time `edge_secret_missing` warning records the misconfiguration in production.

**Why not candidate (a), a loopback/trusted-peer check.** The production app is a Docker container published as `127.0.0.1:7749:7749` behind the Cloudflare tunnel (`docs/runbooks/deployment.md` §8). Inside the container the socket peer is the Docker bridge gateway, not loopback, and a Next.js Route Handler exposes no socket peer at all (the Web `Request` has no `remoteAddress`). A peer-address gate would therefore either always fail (throttling everyone) or require trusting yet another client-supplied header — the defect being fixed. Loopback binding also does not stop a process on the operator workstation from calling `127.0.0.1:7749` directly. The shared secret authenticates the edge for every peer, loopback included. Candidate (b) was chosen; candidate (c) adds nothing implementable at this layer.

**Deployment precondition.** The Cloudflare zone's Transform Rule must set `X-Co-Newbiz-Edge` to `CO_NEWBIZ_EDGE_SECRET`, and both must be rotated together. If unmet, the app fails closed (no bypass); the observable effect is shared throttling and OAuth DCR running at the shared limit. Documented in `docs/runbooks/deployment.md` §8 and `deployment_ko.md`, `.env.sample`, and `docs/security/security-model.md`.

### 2. Malformed percent-encoding is a 4xx

New `app/web-next/middleware.ts` inspects the raw pathname before route matching. `lib/request-path.ts` `hasMalformedPercentEncoding` runs `decodeURIComponent` on the pathname; a throw means an escape the router's later dynamic-param decode would also reject. The middleware answers `400 invalid_path` before the router can throw, which is why the fix is global rather than per handler: the failing decode happens below the handler.

Measured before the fix (production container, 7749): `/api/share/%E0%A4%A` and `/wiki/%E0%A4%A` returned 500. After the fix (production build, local verify server): both return 400.

### 3. Header baseline on error responses

`next.config.ts` `headers()` applies to normal routed responses but not to error responses generated outside that pipeline — the measured production 500 carried none of the six headers. The middleware now sets the full baseline from `lib/security-headers.ts` on every response, including its own 400 and any later error response. Next copies middleware response headers onto the underlying response before routing continues, so they survive a handler or router error. As belt-and-suspenders, `applySecurityHeaders` is also applied in `lib/envelope.ts` `fail()`, so an API error envelope invoked directly (tests, MCP in-process relay) carries the set.

Measured after the fix (production build): a 400 for `%E0%A4%A` and a real 500 (share route against a database without tables) both carry CSP, nosniff, `X-Frame-Options`, Referrer-Policy, HSTS and Permissions-Policy.

## Risks and residuals

| Item | Rationale |
|---|---|
| The edge secret is a static shared secret | An attacker who can read the Cloudflare zone configuration can also change the origin/DNS; the secret is not a weaker control than zone access. Rotation is documented and fail-closed on a partial rotation. |
| The Transform Rule lives outside this repository | Operator-owned, like the tunnel and zone rules already documented. Until it exists the app fails closed; no bypass. |
| The path guard covers HTTP requests through Next only | The in-process MCP relay builds its own paths from server-side constants; a malformed path cannot originate from an unauthenticated caller there. |
| Static-asset 404s are outside the middleware matcher | Those responses serve no application data and are excluded to keep the asset path cheap; the dynamic and API surfaces the assessment covers are matched. |

## Tests

`tests/unit/web-followup-hardening.test.ts` (new): secret-authenticated identity, forged header with missing/wrong/truncated secret collapsing to the shared bucket, unconfigured-secret fail-closed, trust-without-secret and secret-without-trust, XFF still ignored; malformed-encoding classification; middleware 400 per public dynamic route shape (`/api/share`, `/wiki`, both `.well-known` catch-alls) with the full header baseline; pass-through baseline; 4xx and 5xx envelopes with the baseline; a real `route()`-thrown 500 with the baseline.

Updated for the second trust condition: `tests/unit/login-throttle.test.ts`, `tests/unit/register-rate-limit.test.ts`, `tests/unit/web-assessment-remediation.test.ts`, `tests/unit/mcp-oauth.test.ts`, `tests/unit/root-env.test.ts` (new SSOT key), plus `tests/unit/helpers/edge-identity.ts` (shared test support).

## Residual / not fixable from the ticket alone

This implements the three requested items but does not assert that any specific assessment finding is closed. co-security must run the bounded retest; the ticket stays `waiting` with that dependency.
