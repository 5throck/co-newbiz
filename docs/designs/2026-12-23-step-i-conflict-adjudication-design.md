# STEP I delivery-conflict adjudication (template 0.35.1, T-20261222-009)

- **Spec id**: `2026-12-23-step-i-conflict-adjudication-design`
- **Date**: 2026-12-23
- **Status**: implemented
- **Ticket**: T-20261222-009

## Context

`upgrade-project` on this project at template 0.35.1 reported three PRESERVED
delivery conflicts (exit 1): `.github/workflows/ci.yml` MARKER_LOSS
(U-20261211-001), and equal-version drift in `scripts/lib/auth.ts` and
`scripts/lib/ssrf.ts`. No `--disposition` or overwrite was applied during the
STEP I wave.

## Decisions

1. **`.github/workflows/ci.yml` — port template-side, retire the LOCAL-PATCH.**
   The root workspace adopted the conditional
   `Install web dependencies for variant audit` step in
   `templates/common/.github/workflows/ci.yml` (runs only when
   `app/web-next/bun.lock` exists; root PR for T-20261222-009). This project drops
   the `LOCAL-PATCH(upstream-request: U-20261211-001)` marker comment while
   keeping the step; the next template delivery matches byte-for-byte.
2. **`scripts/lib/auth.ts` — port template-side (version bump 1.0.0 → 1.1.0).**
   `export const PBKDF2_ITERATIONS` is generic and is promoted to the L0+L1
   template script; this project receives `1.1.0` through the normal
   `SYNC_IF_NEWER` delivery with no local fork.
3. **`scripts/lib/ssrf.ts` — keep the project-side training-profile guard as a
   registered LOCAL-PATCH on the rebased template 1.3.0 body.**
   `assertIntegrationAllowed()` in `fetchPinned()` / `safeFetch()` is the
   project's training-profile no-outbound-network control (design §9.2) and
   imports the project-only `db/lib/deployment-profile.ts`, so it cannot be
   adopted template-side. The file is rebased from template 1.2.0 to 1.3.0
   (scoped IPv6 SSRF ranges + IPv4-embedded handling from T-20261222-018) plus
   the two guard calls, and its `@version` moves to `1.3.1` (PROJECT_AHEAD so
   the engine preserves it and records a backport row instead of a conflict).
   The header carries `LOCAL-PATCH(upstream-request: pending)` (ADR-0097);
   upstream request recorded: add a generic preflight-guard hook to the
   delivered `scripts/lib/ssrf.ts` so this fork can be retired.

## Verification

- `bun test tests/unit/auth-audit-origin.test.ts tests/unit/auth-refusal-audit.test.ts tests/unit/login-audit-origin.test.ts tests/unit/migration-0234-audit-origin-context.test.ts`
- `bun test` targeted training/ssrf suites (`rg safeFetch tests/unit`)
- `bun scripts/audit.ts`
- `bun scripts/upgrade-project.ts Projects/co-newbiz --dry-run --prune-removed`
  exits 0 with `auth.ts` UPDATE 1.0.0 → 1.1.0, `ci.yml` in sync, and
  `ssrf.ts` listed only as PENDING BACKPORT PROJECT_AHEAD.
- `bun scripts/verify-delivered-versions.ts` reports no `[conflict]`.
