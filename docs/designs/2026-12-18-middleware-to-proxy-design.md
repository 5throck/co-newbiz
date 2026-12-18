# Next 16 middleware-to-proxy rename (design 2026-12-18)

## Problem

Next.js 16.5.1 deprecates the `middleware.ts` file convention and warns on every
dev/prod start: the convention is renamed to `proxy.ts` with a `proxy` export
(`npx @next/codemod@canary middleware-to-proxy`). The dev log at
`app/web-next/.next/dev/logs/next-development.log` showed the deprecation
warning at boot.

## Approach

- Ran `@next/codemod@canary middleware-to-proxy` in `app/web-next`: the file
  moved `middleware.ts` → `proxy.ts` and the export renamed
  `middleware` → `proxy`. The behavior is unchanged: the matcher, malformed
  percent-encoding 400 (`invalid_path`) and the security-header baseline on
  every response (T-20261208-007 items 2–3) stay as they were.
- Updated references that named the old file: the regression test import
  (`tests/unit/web-followup-hardening.test.ts`), the i18n-lint scan set
  (`scripts/co-newbiz/i18n-lint.ts` v1.3.1 `SCAN_FILES`), its coverage test
  (`tests/unit/i18n-lint-coverage.test.ts`), and current-state docs/comments
  (`docs/security/security-model.md`, `docs/architecture/ui-spec.md`,
  `app/web-next/lib/auth.ts`, `app/web-next/proxy.ts` header).
- Regenerated `app/web-next/lib/library.generated.ts`; historical design docs
  and ADRs keep their original wording.

## Risks and residuals

| Item | Rationale |
|---|---|
| Next 16 `proxy.ts` runtime default | The file only uses `NextRequest`/`NextResponse` and static header helpers; behavior matches the former edge middleware (verified by the existing regression suite). |
| Historical docs still mention `middleware.ts` | Accepted design records describe the state at their date; only current-state docs are updated. |

## Tests

`tests/unit/web-followup-hardening.test.ts` (proxy 400 per public dynamic route
shape with the header baseline, pass-through baseline), `tests/unit/i18n-lint-coverage.test.ts`
(scan set includes `app/web-next/proxy.ts`) and `bun run lint:i18n`.
