# Web Assessment Final Residuals — bounded request receive, client bundle version scrub

- **Status**: implemented
- **Date**: 2026-12-19
- **Assessment**: security assessment report v12 (engagement `37ff0dbe-0563-48e8-95e3-81faa3073b7a`)
- **Scope**: co-newbiz Next.js web application (`app/web-next`), dev `127.0.0.1:7748` and production container `127.0.0.1:7749`; dev/e2e/prod activation surfaces and the scenario test harness
- **Follow-up to**: `2026-12-18-web-assessment-residual-remediation-design.md` (PR #1285/#1286), `2026-12-08-web-followup-hardening-design.md`

## Context

Report v12 left two items explicitly as documented residuals after the 2026-12-18 remediation
round:

1. **FIND-0015 — stalled-upload read-timeout limb (T-20261208-011)**. The handler-level 5 s
   body-read race in `lib/public-route-guards.ts` cannot bound a stalled upload because Next
   materializes the request body before the Route Handler runs. Today only the HTTP layer
   (bare `400` on half-close) and the Cloudflare edge (~15 s reset for a fully stalled body;
   a 1-byte/s drip measured unbounded past 150 s) limit a stalled body at the origin's
   ingress — not the origin process itself.
2. **FIND-0018 — exact framework version exposure in client bundles**. `X-Powered-By` is
   already removed by `poweredByHeader: false`, but built static chunks still contain exact
   framework version literals including `window.next={version:"16.5.1"}` and symbol keys such
   as `@next/...@16.5.1`; React's exact version can also appear in some builds. The
   `/.well-known` issuer hostname is required by OAuth metadata discovery and remains an
   accepted low-severity residual.

## Decisions

### 1. Socket/request-level bound on the request-receive phase (preload)

New CommonJS preload module `app/web-next/lib/http-timeout-preload.cjs` (CJS because it runs
as a Bun/Node `--preload` script before the server module graph loads):

- Patch `node:http` server creation so every server created by Next (and directly in tests)
  receives bounded receive-phase timeouts:
  - `server.requestTimeout` — default `15_000` ms, overridable with
    `CO_NEWBIZ_REQUEST_TIMEOUT_MS`.
  - `server.headersTimeout` — default `10_000` ms, overridable with
    `CO_NEWBIZ_HEADERS_TIMEOUT_MS`.
  - Native properties are also set where supported; Bun 1.4.5 ignores
    `server.requestTimeout`/`server.headersTimeout` for stalled request bodies, so the
    defense-in-depth timer below is what supplies the bound there.
- **Defense-in-depth `request`-event timer**: on the `request` event, start a timer bounded
  by the request timeout and clear it when the request body receive phase completes — on
  `req` `end`, `aborted`, `error`, or `close`. The timer is **not** cleared on `res`
  `finish`/`close` alone, so a long legitimate streaming response (e.g. SSE) is never cut
  once the request body has been fully received. If the receive phase has not completed when
  the timer fires, respond `408` JSON with `Connection: close` where the response is still
  writable and tear the socket down (destroy it directly when not writable), then clean up
  the timer.
- Bounded outcome contract: a stalled upload must not remain `no_response` past the
  configured bound. Verify with `scripts/co-newbiz/body-timeout-probe.ts` against dev and
  production — after `>= timeout` a stalled request must yield a bounded outcome (e.g. a
  status such as `408`/`400`, or peer close/reset), not the unbounded `no_response`
  observation measured before this change.

**Activation on every runtime surface**:

- `app/web-next/package.json` — `dev` and `start` scripts prefix
  `BUN_OPTIONS="--preload ./lib/http-timeout-preload.cjs"` (relative to
  `app/web-next`, the script working directory).
- `docker/Dockerfile` — set
  `ENV BUN_OPTIONS="--preload /repo/app/web-next/lib/http-timeout-preload.cjs"` on the
  runtime stage so the production container is covered without depending on the npm script.
- `tests/scenarios/_support/harness.ts` — the spawned `next start` server environment passes
  `BUN_OPTIONS` with the preload (absolute path), so e2e scenario servers run under the same
  bound as dev/prod.
- `BUN_OPTIONS` propagation to Next child processes is already confirmed
  (`BUN_OPTIONS="--preload ..." bun --bun next --version`).

### 2. Scrub exact framework version literals from client output (FIND-0018)

New Turbopack loader `app/web-next/lib/next-version-scrub-loader.cjs` registered in
`app/web-next/next.config.ts` under `turbopack.rules` for browser modules under
`node_modules/{next,react,react-dom}` (condition `browser` plus a path match for those
packages). Exact framework versions (Next.js, React, React-dom and Next's compiled React
canary versions) are read from the installed packages in `next.config.ts` and passed as
loader options. The loader replaces standalone exact version literals in client chunks with
the neutral placeholder `0.0.0` consistently across all chunks, preserving symbol-key
consistency (`@next/...@<placeholder>` stays uniform so internal symbol keys do not collide
or diverge between chunks). Non-version content is preserved — larger numbers such as
`16.5.10`, `116.5.1` and `v16.5.1` are untouched. The transform is idempotent. No post-build
scrub script is used; the compile-time loader path is the implemented solution.

`X-Powered-By` remains absent. The `/.well-known` issuer hostname is required by the OAuth
metadata documents and is recorded as an accepted low-severity residual — it cannot be
hidden without breaking MCP OAuth discovery. Dev source maps (`.js.map`) may still contain the
original versions in `sourcesContent` (dev only; the production build emitted no matching
maps); this is recorded as an accepted dev residual.

## Implementation results

**Part A — request-receive timeout preload.** `app/web-next/lib/http-timeout-preload.cjs`
patches `node:http` `createServer` process-wide, sets native `server.requestTimeout` /
`server.headersTimeout` where supported, and arms a `request`-event receive-phase timer
cleared on `req` `end`/`aborted`/`error`/`close` (not on response finish). Env defaults are
`CO_NEWBIZ_REQUEST_TIMEOUT_MS=15000` and `CO_NEWBIZ_HEADERS_TIMEOUT_MS=10000`; invalid,
zero, negative, fractional or non-integer values fall back to the defaults. On expiry the
server answers `408` JSON (`request_timeout`) with `Connection: close` and tears down the
socket. Activation: `BUN_OPTIONS="--preload ./lib/http-timeout-preload.cjs"` in the
`app/web-next` `dev`/`start` scripts, `ENV BUN_OPTIONS="--preload
/repo/app/web-next/lib/http-timeout-preload.cjs"` in the `docker/Dockerfile` runtime stage,
and `BUN_OPTIONS` with the absolute preload path in the spawned scenario server environment.

Empirical check (env timeout 600 ms): a stalled raw POST (`Content-Length: 500`, partial
body, no half-close) received `408` JSON with `Connection: close` and the socket closed at
~613 ms; a normal complete POST returned `200`; a streaming response of 1207 ms and a held
GET of 1503 ms both completed fully past the 600 ms timeout (not cut) because the request
body had been received.

**Part B — client framework version scrub.** Chosen path is the Turbopack loader
`app/web-next/lib/next-version-scrub-loader.cjs` registered in `next.config.ts`
`turbopack.rules` for browser modules under `node_modules/{next,react,react-dom}`; there is
no post-build scrub script. Verified production `next build` chunks contain zero hits for
`16.5.1` / `19.3.1` / `19.3.0-canary-*`, and dev chunks contain zero hits too (e.g.
`window.next={version:"0.0.0",appDir:!0}` with consistent symbol keys). Residuals: dev
source maps (`.js.map`) may still contain original versions in `sourcesContent` (dev only;
production emitted no matching maps); the `/.well-known` issuer hostname remains
OAuth-spec-inherent accepted residual.

**Tests and gates:** new `tests/unit/http-timeout-preload.test.ts` and
`tests/unit/next-version-scrub.test.ts`; targeted run passed 204 tests across 8 files; audit
passed; `typecheck:baseline` OK; web `tsc` 0 errors; Biome clean.

## Verification

Unit tests (new `tests/unit/http-timeout-preload.test.ts` and
`tests/unit/next-version-scrub.test.ts`):

- **Preload timeout semantics**: env parsing defaults 15000 ms / 10000 ms, positive integer
  overrides, invalid/zero/negative/fractional/non-finite values fall back to defaults; a
  throwaway `node:http` server started with `BUN_OPTIONS="--preload ..."` has the configured
  native timeouts; a stalled raw socket that declares a body and never completes receives a
  bounded outcome within the timeout (`408` JSON with `request_timeout` and
  `Connection: close`, and/or socket teardown); a complete request body still succeeds; a
  streaming response longer than the request timeout is not cut; the preload patch is
  idempotent; the absolute preload path resolves to the shipped file.
- **Scrub transform**: pure replacement of exact version literals with `0.0.0` for
  `window.next`, symbol-key versions, package `@version` strings and standalone canary
  versions; consistent replacement across chunks; idempotence; preservation of non-version
  content including numbers such as `16.5.10` / `116.5.1` / `v16.5.1`; `getOptions()` and
  `this.query` loader entry points; `next.config.ts` Turbopack rule wiring for browser
  Next/React modules (`poweredByHeader: false` remains).
- **Probe**: `scripts/co-newbiz/body-timeout-probe.ts` against dev `127.0.0.1:7748` and prod
  `127.0.0.1:7749` with `--stall-ms 20000` — a stalled upload must not remain `no_response`
  past the bound; expect a bounded outcome (`408`/peer close/reset).
- **Bundle grep**: built static chunks on both dev and production contain no exact
  Next/React version literal and no `window.next={version:"<exact>"}`; `X-Powered-By` absent.
  Production emitted no matching source maps; dev `.js.map` `sourcesContent` may still
  contain the original versions (accepted dev residual).

Live verification after deploy on dev `127.0.0.1:7748` and production `127.0.0.1:7749`:

1. `body-timeout-probe.ts` with a stall beyond the timeout yields a bounded outcome on both
   targets (not `no_response` past the bound).
2. Static chunk scan finds no exact Next/React version literal; `/.well-known` OAuth
   metadata still resolves and carries the spec-required issuer hostname.
3. Normal responses, including long-lived streaming responses, complete unaffected when the
   request body was received within the bound.

## Accessibility and preview verification

- **Accessibility**: exempt — backend/security/build hardening; no user-facing UI change.
- **Preview verification**: exempt — no UI change.

## Risks and acceptances

| Item | Rationale |
|---|---|
| Dev source maps may still contain original version strings | Dev-only `.js.map` files can still contain the original framework versions in `sourcesContent`; the production build emitted no matching maps. Accepted dev residual — served client chunks are scrubbed in both dev and production. |
| `/.well-known` issuer hostname remains visible | Required by OAuth protected-resource / authorization-server metadata for MCP OAuth discovery; cannot be hidden without breaking discovery. Accepted low-severity residual. |
| Request timeout may cut very slow large uploads | Default receive bound is 15 s (headers 10 s). Normal routes complete well within it; slow links or large upload routes (e.g. up to 20 MB) exceeding the bound receive 408/destroy. Tunable via `CO_NEWBIZ_REQUEST_TIMEOUT_MS` / `CO_NEWBIZ_HEADERS_TIMEOUT_MS` without a code change. |
| Preload patch scope | The module patches `node:http` server creation process-wide, affecting every server created in a process with the preload (Next server, tests, scripts). It only sets receive-phase timeouts/timers and does not alter response duration; documented and unit-tested. |
| Scrubbed version may affect diagnostics | Replacing exact framework versions with `0.0.0` removes the version from client-visible bundles and devtools; server-side `package.json` and logs remain the source of truth for diagnostics. Symbol-key consistency is preserved by uniform replacement. |

## Residual / not fixable from this design alone

Findings close only against a passing co-security retest; this design implements the two
residual fixes and the dev/e2e/prod activation, and does not declare any FIND-00xx closed.
No schema, migration, or database change is introduced; two new optional environment
variables (`CO_NEWBIZ_REQUEST_TIMEOUT_MS`, `CO_NEWBIZ_HEADERS_TIMEOUT_MS`) have defaults and
are not required for deployment. The Turbopack loader covers dev and production chunks (no
post-build script); the dev source-map `sourcesContent` residual and the `.well-known` issuer
hostname remain accepted low-severity residuals.
