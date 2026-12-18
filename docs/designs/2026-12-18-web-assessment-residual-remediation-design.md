# Web Assessment Residual Remediation — image endpoint block, CORS allowlist, public page throttle, deploy refresh

- **Status**: implemented
- **Date**: 2026-12-18
- **Assessment**: security assessment report v12 (engagement `37ff0dbe-0563-48e8-95e3-81faa3073b7a`)
- **Scope**: co-newbiz Next.js web application (`app/web-next`), public/unauthenticated surfaces — dev `127.0.0.1:7748` and production container `127.0.0.1:7749`
- **Follow-up to**: `2026-12-08-web-assessment-remediation-design.md`, `2026-12-08-web-followup-hardening-design.md`
- **Superseded in part by**: `2026-12-19-web-assessment-final-residuals-design.md` (FIND-0015 stalled-upload socket bound, FIND-0018 client bundle framework version scrub)

## Context

Report v12 leaves three unresolved remediation items plus one already-fixed item whose live
container is stale:

- **FIND-0015** — public request ceilings: body-size, read-timeout and concurrency guards exist
  in `lib/public-route-guards.ts`, and the share-limiter limb is fixed in current code, but the
  unbounded public SSR `GET /` (~676 KB, `no-store`) under ~600 concurrent requests degraded
  health. The 5 s handler read timeout cannot bound a stalled upload because Next materializes
  the body before handler dispatch — a recorded residual, not resolved here; the socket-level
  receive bound is implemented by the `2026-12-19-web-assessment-final-residuals-design.md`
  request-receive timeout preload.
- **FIND-0031** — Next.js `/_next/image` accepts a backslash URL (`/\host/path`) that bypasses
  the remote image allowlist (SSRF). Live probes on dev `127.0.0.1:7748` and prod
  `127.0.0.1:7749` still reach the optimizer via
  `/_next/image?url=%2F%5Chost.docker.internal%3A7749%2Fapi%2Fhealth…` (prod 500, dev 404
  invalid internal response). The app has no `next/image` usage.
- **FIND-0032** — public OAuth endpoints (`/api/oauth/register`, `/api/oauth/token`,
  `/api/oauth/revoke`, `/.well-known/openid-configuration`,
  `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`) return
  `Access-Control-Allow-Origin: *` from `lib/mcp/cors.ts`, with no
  `Access-Control-Allow-Credentials`.
- **FIND-0017 / 0020 / 0027 / 0028 / 0035** — already addressed in the current tree (uniform
  401, no 423/unlock disclosure, soft lockout, share limiter, trusted edge identity with
  `X-Co-Newbiz-Edge` secret). The running production container carries an older image
  (`org.opencontainers.image.revision=71f95d1d…`, built 2026-12-12), so report status is stale
  against the deployed artifact.
- **FIND-0018** — low severity, documented residual: `poweredByHeader: false` already removes
  `X-Powered-By`; client bundle Next/React version strings and the `/.well-known` issuer
  hostname are framework/OAuth-spec-inherent. The client bundle framework version literals are
  scrubbed to `0.0.0` by the `2026-12-19-web-assessment-final-residuals-design.md` Turbopack
  loader; the `/.well-known` issuer hostname remains the accepted OAuth-spec residual.

## Decisions

### 1. Block `/_next/image` and disable the image optimizer

- `app/web-next/proxy.ts`: remove `_next/image` from the matcher exclusion (matcher becomes
  `["/((?!_next/static|favicon.ico).*)"]`) and block by prefix — `isImageEndpoint(pathname)`
  tests `pathname.startsWith("/_next/image")`, not only the exact route. Any `/_next/image`
  request, including prefix variants (`/_next/imageX`), subpaths and encoded variants such as
  `/_next/image%2Fx`, is answered with a `404` JSON envelope (`not_found`,
  `Cache-Control: no-store`) carrying the full security-header baseline from
  `lib/security-headers.ts`. The block runs before the page limiter and before pass-through,
  so the request never reaches Next's optimizer; this holds even for a future route change
  or a query-string variant.
- `app/web-next/next.config.ts`: set `images: { unoptimized: true }` as defense-in-depth.
  Next's own `/_next/image*` handler checks `imagesConfig.loader !== "default" ||
  imagesConfig.unoptimized` and returns 404 before optimization — the flag does not literally
  remove the route from the build. The proxy prefix block is the network-reachable control
  (covering prefix and encoded variants), and the config flag keeps the optimizer disabled
  even if the proxy matcher is later edited. No `next/image` usage exists in the application,
  so there is no UI change.

**Why both layers.** The proxy prefix block rejects the network-reachable surface on every
host (dev/prod) with a stable status, including prefix and encoded variants;
`images.unoptimized` makes Next's own optimizer handler answer 404 before any optimization,
without claiming the route is absent from the build. Neither relies on the other.

### 2. Explicit CORS allowlist for public OAuth endpoints

Replace the wildcard `PUBLIC_CORS` in `app/web-next/lib/mcp/cors.ts` with a request-aware
policy built on `allowedOrigins(request)` from `lib/mcp/config.ts` (pinned
`CO_NEWBIZ_PUBLIC_ORIGIN` plus `CO_NEWBIZ_MCP_ALLOWED_ORIGINS`, same trailing-slash
normalization as `originAllowed`):

- `withCors(res, request)`: if the request carries an `Origin` that matches an allowed origin,
  echo the normalized matched origin (trimmed, trailing slashes stripped; a literal `*` is
  never echoed) in `Access-Control-Allow-Origin`; always send `Vary: Origin` (appended,
  deduplicated, so a proxy cache never mixes responses). An absent `Origin` (non-browser
  client) gets no CORS header but the endpoint works unchanged; a present non-allowlisted
  `Origin` gets no `Access-Control-Allow-Origin`, so the browser blocks it.
- `preflight(request)`: `204` with `Vary: Origin`; when the request `Origin` is allowed, add
  the echoed normalized `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`,
  `Access-Control-Allow-Headers` (`Content-Type, Authorization, MCP-Protocol-Version`) and
  `Access-Control-Max-Age: 600`. When absent or denied, return `204` with `Vary: Origin` only.
- Never emit `Access-Control-Allow-Origin: *` or `Access-Control-Allow-Credentials`; these
  endpoints carry no cookies and no ambient authority, and the policy must not change that.

Update every caller to pass the request:
`lib/mcp/well-known.ts`,
`app/.well-known/openid-configuration/[[...path]]/route.ts`,
`app/.well-known/oauth-authorization-server/[[...path]]/route.ts`,
`app/.well-known/oauth-protected-resource/[[...path]]/route.ts`,
`app/api/oauth/register/route.ts`, `app/api/oauth/token/route.ts`,
`app/api/oauth/revoke/route.ts` (including their `OPTIONS` handlers).
`/api/mcp` and `/oauth/authorize` keep their own existing Origin enforcement.

### 3. Proxy-level public page two-window sliding limiter (FIND-0015 SSR limb)

New pure module `app/web-next/lib/public-traffic-guard.ts`:

- **Key**: `resolveClientIdentity(request).key` — the same trusted-edge resolver used by login,
  registration and OAuth (fail-closed shared `untrusted-direct` bucket when the edge secret is
  absent or wrong; `X-Forwarded-For`/`X-Real-IP` ignored). A forged forwarding header cannot
  mint a fresh page bucket.
- **Rule**: two sliding windows per identity (named constants) — **burst** 120 requests per
  10 seconds and **sustained** 1200 requests per 60 seconds. Bounded map (e.g. 10,000 tracked
  identities, overflow keys share one bucket) with accepted timestamps pruned to the longest
  window so memory stays bounded. Over either limit returns 429 (see Response).
- **Scope**: all non-API document/page requests (path not starting `/api/`), method `GET` or
  `HEAD`; skips `/_next/static/*`, `/favicon.ico`, `/_next/image` (already blocked above) and
  `/api/health`. Request headers are not inspected: Next's server adapter strips
  FLIGHT_HEADERS (`rsc`, `next-router-prefetch`) and the internal `_rsc` query before the
  proxy runs, so App Router RSC/prefetch GETs cannot be distinguished here and count like any
  other page request; spoofed `RSC`/`Next-Router-Prefetch` headers do not bypass. Everything
  else that reaches the proxy as a page request is counted. The limiter lives in `proxy.ts`
  after the malformed-path and image-endpoint checks and before
  pass-through/`NextResponse.next()`.
- **Response**: over-limit returns `429` JSON envelope
  (`{ data: null, meta: {}, error: { code: "rate_limited", message: … } }`) with
  `Retry-After` (whole seconds until the oldest counted request leaves the violated window,
  minimum 1) and the full security-header baseline; `Cache-Control: no-store`.
- **Test seam**: export a reset helper (`resetPublicTrafficGuardForTest()`) and keep the
  windows/state injectable or time-parameterized so tests are deterministic.

Normal navigation prefetch fan-out (~30 requests per page load; measured ~5 req/s in the
wayfinding e2e) fits the 120/10 s burst and 1200/60 s sustained budgets. A 600-request
concurrent SSR burst is capped at 120 in the first 10 s (480 rejected), closing the FIND-0015
SSR limb. This bounds the unbounded-SSR limb only. Handler body-size/concurrency guards are
unchanged, and the stalled-upload limitation remains the recorded risk acceptance below — the
page limiter is not claimed to bound stalled uploads. The socket-level receive bound is
supplied by the `2026-12-19-web-assessment-final-residuals-design.md` request-receive preload
(`CO_NEWBIZ_REQUEST_TIMEOUT_MS` default 15000 ms; 408 JSON + `Connection: close`).

### 4. Verify fixed findings and redeploy both targets

The current tree already contains the fixes for FIND-0017/0020/0027/0028/0035 (uniform 401
with no 423/unlock disclosure, soft lockout where a correct password still authenticates,
share-link limiter, trusted edge identity). After the three changes above, deploy the current
tree to **both** targets — refresh dev on `127.0.0.1:7748` and rebuild/redeploy the production
container on `127.0.0.1:7749` (replacing image revision `71f95d1d…`, built 2026-12-12) — and
repeat the report v12 probes against both.

### 5. FIND-0018 documented residual

`poweredByHeader: false` remains in `next.config.ts` and removes `X-Powered-By`. Client bundle
Next/React version strings and the `/.well-known` issuer hostname (required by OAuth metadata)
are framework/spec-inherent and accepted as low-severity residual; they are recorded here and
not silently ignored. Superseded in part by
`2026-12-19-web-assessment-final-residuals-design.md` §2: exact Next/React version literals in
client chunks are scrubbed to `0.0.0` (dev source maps may still carry original versions in
`sourcesContent`), while the `/.well-known` issuer hostname remains the accepted OAuth-spec
residual.

## Risks and acceptances

| Item | Rationale |
|---|---|
| Stalled upload is still not bounded by the handler 408 (2026-12-18 state; addressed 2026-12-19) | Next materializes the body before the Route Handler runs; the HTTP layer bounds half-closed bodies (`400`) and the Cloudflare edge resets a fully stalled body at ~15 s (1-byte/s drip measured unbounded past 150 s on 2026-12-09). Unchanged from the 2026-12-08 acceptance; a socket-level bound is a separate decision. The new page limiter does not change this. **Addressed by `2026-12-19-web-assessment-final-residuals-design.md`:** the `http-timeout-preload.cjs` request-receive timer enforces `CO_NEWBIZ_REQUEST_TIMEOUT_MS` (default 15000 ms) with 408 JSON + `Connection: close` + socket teardown. |
| Page limiter is in-memory, per-process and resets on restart | Single production container today; a restart widens both windows. Same acceptance as the other in-memory limiters (DEC-20261111-02). |
| Fail-closed identity shares one 120/10 s + 1200/60 s page budget | If `CO_NEWBIZ_TRUST_PROXY_HEADERS`/`CO_NEWBIZ_EDGE_SECRET` or the Cloudflare Transform Rule is missing, all callers share the untrusted bucket and legitimate page loads can be throttled together. This is the existing documented fail-closed deployment precondition, not a bypass. |
| Page limiter counts non-API static paths outside the skip list (e.g. `public/` images) | The skip list covers only the known framework/health paths; counting other static assets toward the page budget is conservative. Tune constants or extend the skip list only through a documented change. |
| App Router RSC/prefetch GET requests count toward the limiter budgets | Next's server adapter strips `rsc`/`next-router-prefetch` headers and the internal `_rsc` query before the proxy runs, so header inspection cannot distinguish RSC/prefetch traffic there; headers are not inspected and a spoofed `RSC`/`Next-Router-Prefetch` header counts like any other page request (no bypass). The two windows keep normal navigation usable: prefetch fan-out (~30 requests per page load; measured ~5 req/s in the wayfinding e2e) fits 120/10 s and 1200/60 s, while a 600-request concurrent SSR burst is capped at 120 in the first 10 s (480 rejected). |
| CORS allowlist requires browser-based MCP clients to be listed | `CO_NEWBIZ_PUBLIC_ORIGIN` is always allowed; any other browser origin needs `CO_NEWBIZ_MCP_ALLOWED_ORIGINS`. Non-browser MCP clients (no Origin header) are unaffected. Check the deployment env includes intended client origins. |
| Allowed origins derive from request `Host` when `CO_NEWBIZ_PUBLIC_ORIGIN` is unset | Acceptable for local dev; production must pin `CO_NEWBIZ_PUBLIC_ORIGIN` (existing deployment §8 precondition), otherwise a spoofed Host could mint an allowed origin. |
| `images.unoptimized: true` disables future `next/image` optimization | Intentional for now (zero usage). If `next/image` is adopted later, revisit optimizer remote allowlist and re-enable through a recorded design change. |

## Verification and tests

Unit tests (new `tests/unit/web-assessment-residual-remediation.test.ts`, extending existing
harness patterns):

- Proxy: `/_next/image` (including the `url=%2F%5Chost.docker.internal%3A7749%2Fapi%2Fhealth`
  form) returns 404 with the full security-header baseline, no `x-middleware-next` pass-through
  and `Cache-Control: no-store`; prefix variants (`/_next/imageX`, `/_next/image%2Fx`, subpaths
  such as `/_next/image/x`) are blocked too and never reach the limiter (404 not 429); normal
  document pass-through and malformed-path 400 behavior unchanged. The legacy proxy regression
  suite (`tests/unit/web-followup-hardening.test.ts`) builds a real `Request` now that the
  proxy reads `method` for the page limiter, and resets the limiter state between tests
  (compatibility preserved).
- Page throttle: burst window — requests 1–120 pass, 121st returns 429 with `Retry-After`,
  `rate_limited` envelope, `Cache-Control: no-store` and baseline; burst window slides and
  `Retry-After` counts from the oldest hit; sustained window denies past 1200/60 s and
  `Retry-After` counts from its oldest hit, including traffic spread below the burst ceiling;
  spoofed `RSC` and `Next-Router-Prefetch` headers do not bypass and count normally; reset
  helper clears state; skip list (`/_next/static`, `/favicon.ico`, `/_next/image`, `/api/health`)
  and non-GET/HEAD/API paths are not counted; fail-closed shared identity still limits.
  Bounded-memory assertions: denied hits are not recorded in the timestamp array, per-key
  timestamps prune to the longest window, the tracked-key map caps at `maxKeys` with extra
  identities sharing one overflow bucket, and expired keys are swept when the map is full so a
  fresh identity gets its own bucket.
- CORS: allowlisted `Origin` echoes its normalized value (trimmed/trailing-slash-stripped)
  with `Vary: Origin`; non-allowlisted and absent `Origin` produce no
  `Access-Control-Allow-Origin`; a literal `*` `Origin` is never echoed; `*` and
  `Access-Control-Allow-Credentials` appear never; `Vary: Origin` is appended and
  deduplicated; `OPTIONS` returns 204 with allow methods/headers/max-age only for an allowed
  origin; `CO_NEWBIZ_PUBLIC_ORIGIN` and `CO_NEWBIZ_MCP_ALLOWED_ORIGINS` both honored. The
  well-known route handlers pass the request through to CORS, and the real DB-backed OAuth
  route handlers (`register`, `token`, `revoke`) are wired end-to-end: `OPTIONS` and `POST`
  echo only an allowed `Origin` and never `*` or credentials.
- Config: `next.config.ts` exposes `images.unoptimized === true` and
  `poweredByHeader === false`; security-header baseline unchanged.

Live verification after deploy on dev `127.0.0.1:7748` and prod `127.0.0.1:7749`:

1. `/_next/image?url=%2F%5Chost.docker.internal%3A7749%2Fapi%2Fhealth…` → 404 on both, with
   security headers; confirm no upstream fetch in logs.
2. OAuth endpoints and their `OPTIONS` return no `Access-Control-Allow-Origin: *`; an allowed
   origin echoes, an arbitrary origin gets none, no credentials header.
3. Login returns uniform 401 without 423/unlock timestamps; share endpoint is throttled;
   `X-Powered-By` absent; security baseline present on 2xx/4xx/5xx.
4. A bounded plain document `GET` burst above 120 requests within 10 s from one identity
   returns 429 with `Retry-After` while `/api/health` stays 200; sustained traffic above 1200
   within 60 s also returns 429. Normal single-user navigation, including App Router
   RSC/prefetch requests, remains within both windows (headers are not inspected and a
   spoofed `RSC`/`Next-Router-Prefetch` header does not bypass).
5. Confirm production image revision is newer than `71f95d1d…` (built 2026-12-12) and carries
   these changes before treating the report's fixed-finding rows as retestable.

## Accessibility and preview verification

- **Accessibility**: exempt — pure backend/proxy/security hardening; no user-facing UI change.
- **Preview verification**: exempt — no UI change.

## Residual / not fixable from this design alone

Findings close only against a passing co-security retest; this design implements the
remediation and the deploy update but does not declare any FIND-00xx closed. Report v12's
status rows are stale because production ran the 2026-12-12 image; refresh after both dev and
prod carry the new build and the bounded retest runs. No schema, migration, or new environment
variable is introduced. The two follow-up residuals from this round — the stalled-upload
socket-level receive bound and the client bundle framework version scrub — are recorded in
`docs/designs/2026-12-19-web-assessment-final-residuals-design.md`; the `/.well-known` issuer
hostname remains an accepted OAuth-spec residual.
