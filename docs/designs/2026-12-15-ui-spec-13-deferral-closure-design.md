---
title: "UI spec §13 deferral closure — drop the dead route allowlist entry and the orphan component code"
status: implemented
date: 2026-12-15
owner: docs-writer (documentation), frontend-engineer (dead code removal, same batch)
domain: technical/design
lang: en
related: docs/architecture/ui-spec.md, app/web-next/lib/navigation.ts, app/web-next/components/DataTab.tsx, app/web-next/lib/glossary-provider.tsx, tests/unit/table-sizing.test.ts, scripts/co-newbiz/i18n-lint.baseline.json
spec: 2026-12-15-ui-spec-13-deferral-closure-design
---

# UI spec §13 deferral closure

## Problem

`docs/architecture/ui-spec.md` §13 kept three remaining deferrals after PR #7d73c56b closed items 1–3:

- Item 4: `/projects/[id]/pipeline` sat in `NON_MENU_ROUTES` (`app/web-next/lib/navigation.ts`) with no `page.tsx` — a dead allowlist entry.
- Item 5: `app/web-next/components/DataTab.tsx` had no importers, and `GlossaryText` in `app/web-next/lib/glossary-provider.tsx` had zero consumers. Both were documented as facts in the §1 banner instead of removed.
- Item 6: §5's old admin section names (`사용자 관리`, `로그 관리`) needed an FR cross-reference check before any wording decision.

Item 7 (S8–S12 detail) is intentionally not duplicated because the as-built ADR entries cover it.

## Decision

- **Item 4** — remove `/projects/[id]/pipeline` from `NON_MENU_ROUTES`. It has no `page.tsx` and no other code, test, dynamic import or doc depends on the entry. Because the navigation parity test exempts dynamic-segment entries from its stale check, no test fixture pinned the entry; the synthetic `/projects/[id]/pipeline` string in `tests/unit/ui-spec-drift.test.ts` is a false-positive control for §13's deferred register, not a list pin, and stays. Route count and drift summary are unchanged (81 routes, 81 documented, 0 findings).
- **Item 5** — delete `app/web-next/components/DataTab.tsx` (plain `rm`; no importer, test, dynamic import or doc consumer). Remove its sole pin — the batch-3 row in `tests/unit/table-sizing.test.ts` — and its stale entry in `scripts/co-newbiz/i18n-lint.baseline.json`. Remove the unused `GlossaryText` export and its now-unused `memo`/`GlossaryTerm` imports from `lib/glossary-provider.tsx`; keep `GlossaryProvider` (mounted in `app/layout.tsx`) and `buildIndex`/`segmentByGlossary` (pinned by `tests/unit/glossary-provider-alias.test.ts`). Update the §1 and §2 as-built banners that stated the two files survived.
- **Item 6** — checked FR/requirements: `docs/architecture/srs.md` does not cite the old admin section names, and its FR ids (e.g. FR-SEC-02, FR-SEC-07) are keyed to role and audit semantics rather than display names, so no FR cross-reference rename is pending. §5 already uses the current UI names (`사용자·토큰`, `감사 로그`). Old names remain only in the Korean wiki guide (`docs/wiki/ko/70-관리자-화면-안내.md` title sentence and `capture-manifest.json` screenshot caption) — outside this document's scope and recorded in §13 rather than changed here.
- **Item 7** — kept as is; confirmed the as-built ADR entries cover S8–S12.

## Verification

`bun scripts/co-newbiz/ui-spec-drift.ts` prints `81 routes, 81 documented, 0 findings`; navigation, table-sizing, glossary-provider and ui-spec-drift test suites pass; `tsc --noEmit` (web-next), `typecheck-baseline.ts`, `biome check` on touched files (0 errors), `lint:i18n`, `validate:language`, `audit.ts` and `audit.ts --spec-check` exit 0.
