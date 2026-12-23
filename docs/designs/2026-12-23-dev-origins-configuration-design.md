# Dev-server origins from configuration only

- **Spec id**: `2026-12-23-dev-origins-configuration-design`
- **Date**: 2026-12-23
- **Status**: implemented
- **Follows**: `2026-12-23-variant-template-source-preparation-design`, which left the built-in list in place.

## Context

`app/web-next/lib/dev-origins.ts` carried the tailnet, LAN and public hosts of one deployment. A project
generated from the variant template would publish and trust them.

## Decisions

1. No host is built in. `allowedDevOrigins` is exactly `CO_NEWBIZ_ALLOWED_DEV_ORIGINS` (process env, else
   the root `.env`). Unset means localhost only, which is stricter than before.
2. A running deployment keeps its behaviour by listing the removed hosts in that variable before it takes
   this change. Production builds ignore the variable.
3. `tests/unit/guarded-fetch.test.ts` fails closed: apart from type imports, the only permitted reference to
   `scripts/lib/ssrf.ts` is a static named import or re-export without `safeFetch` or `fetchPinned`. It also
   scans the files directly under `app/web-next/`. A computed `import()` specifier stays undetectable.

## Verification

Unit tests, type check and audit. With the removed hosts set in the variable, the resolved list equals the
previous one.
