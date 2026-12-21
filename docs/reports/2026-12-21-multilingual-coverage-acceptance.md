---
title: Multilingual coverage — acceptance report (2026-12-21)
status: implemented
lang: en
date: 2026-12-21
related: docs/designs/2026-12-19-multilingual-coverage-design.md, docs/adr/0236-multilingual-coverage-and-japanese-peer-locale.md, docs/adr/0237-localization-drain-single-scheduler-tick.md
---

# Multilingual coverage — acceptance report

## Implemented

- **Locale registry and catalogs**: `ko`, `en` and `ja` are active registry locales (`app/web-next/i18n/locales.json`), fallback chain `ja → en → ko`, Korean is default and master; full translated UI catalogs (`app/web-next/locales/{ko,en,ja}.json`) pass active parity/ICU checks; `ja.eagerLocalization` stays off pending the OD-1 budget decision.
- **S1–S12 content and surfaces**: manifest overlays, deterministic prose catalogization, write-locale capture, glossary locale maps, manuals/library, report snapshots and localized glossary appendix, Japanese report fonts (Noto Sans JP), and the `localization.drain` scheduler handler are implemented across the earlier PR stack (design §8/§10–§12; PRs up to #1310).
- **Wiki redesign (design §9)**: `docs/wiki/{ko,en,ja}` exist with 37 counterpart pages each. `ko` pages keep their Korean filenames and carry shared ASCII `id` frontmatter; legacy Korean slugs are aliases with 308 redirects. `en`/`ja` pages are named `<id>.md`, carry `lang`, `counterpart`, `source_verified_on`, `verified_on`, `verified_build`, `translated_from_build`, `translated_from_hash` and draft `review_status`, and preserve the full structural detail floor (`docs/wiki/_baseline/ko-baseline.json`). `_Sidebar.md`/`_Footer.md` and `_nav-spec.json` exist per locale. The projection, APIs and `/wiki` viewer are locale-aware with fallback metadata, draft/stale badges, capture-pending notices and locale-aware link/manual mapping. `check-wiki-nav.ts` v2.0.0 validates all locale trees from per-locale specs.
- **Translation drift and language-pack gates**: `wiki-drift-report.ts` reports missing/stale/orphan/draft translations (0 missing/stale/orphan today); `locale-pack-check.ts` verifies the §4.5 checklist (active errors, preview warnings; all active locales pass); `docs/guides/ja-style-guide.md` is authored.
- **Docs**: `docs/co-newbiz.context.md` locale/status lines refreshed; `docs/context.md` was not modified.

## Verification evidence

- `bun scripts/co-newbiz/check-wiki-nav.ts` — ko/en/ja pass.
- `bun scripts/co-newbiz/sync-wiki-projection.ts --check` — fresh.
- `bun scripts/co-newbiz/wiki-baseline.ts --check` — 0 findings.
- `bun scripts/co-newbiz/wiki-drift-report.ts` — en/ja 37 pages each, 0 missing/stale/orphan, 37 draft per locale.
- `bun scripts/co-newbiz/locale-pack-check.ts` — PASS for ko/en/ja.
- `bun run lint:i18n` — PASS (3 locales, 0 jargon/union/format/prompt-literal findings).
- `bun run typecheck:web` — clean.
- `bun scripts/audit.ts --spec-evidence-enforce` — all checks passed.
- Targeted unit suites: wiki projection/detail/locale/API/viewer/nav/drift/pack/locale-pack-check, i18n parity/negotiation/registry/namespace, glossary locales/form/term, localization coverage/sync/drain/read/enqueue, locale-coverage, sync-locales, request-locale, me-preferences, library-locales — all pass.

## Known residual and pending items

- **Wiki translations are AI-authored drafts** (`review_status: draft`, translator `claude-sonnet-5-5 (AI draft)`); human final review (`docs-writer` + `i18n-specialist` → human) is the publication step per design §9.5. Draft pages are served with the localized draft badge, and `wiki-drift-report.ts` will flag stale pages when the Korean source changes.
- **Screenshot captures** stay shared Korean-UI captures; en/ja pages show the localized "localized captures are pending" notice (design §9.3; no localized capture pipeline in this initiative).
- **`localized_content` en/ja translation rows and machine backfill/drain runs**: the dev database currently has Korean source rows (609 current rows across `market_sizing_version` and `opportunity_factors`) and no en/ja rows; real translation requires the owner OD-1 LLM budget/provider approval and the dba backfill procedure. `localize-backfill.ts --dry-run` and `locale-coverage.ts` are available as the gated pre-run evidence; no production/live database was touched from the agent worktree.
- **Residual deterministic Korean** remains in the shrink-only i18n-lint baseline (909 lines across 133 files after the residual-closeout localization of the deal overview, stage metadata usage, and customer-CoC finding copy: server-side/model/data taxonomy strings and documented legacy helpers); no new baseline entries were added. Japanese eager localization remains off until the OD-1 budget decision.
