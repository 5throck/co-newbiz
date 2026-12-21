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
- **Japanese runbooks and guidelines**: all 9 runbooks and 4 guidelines now have full Japanese counterparts (`docs/runbooks/*_ja.md`, `docs/guidelines/*_ja.md`, `lang: ja`, `counterpart` = en source) following the Japanese style guide and half-width ASCII parenthesis/colon rule; all are registered under `files.ja` in `docs/runbooks/registry.yaml` and embedded in the library projection (20 `ja` library documents: 7 manuals + 9 runbooks + 4 guidelines).
- **Deterministic locale route tests**: `tests/unit/multilingual-s9-s12-routes.test.ts` disables live LLM use (`CO_NEWBIZ_LLM_PROVIDER=none`, empty API key) before imports and restores the captured environment after the suite, so `gate-brief`/`monitoring-brief` route tests use deterministic synthesis without nondeterministic replies or live-call timeouts.
- **Translation preservation and retry diagnostics**: `i18n.localize_fields` and `_shared.json_retry_reminder` preserve exact digit sequences, source number words as words, source date components, distributive numerals and bracketed markers; the localization job's single retry includes the failing validation paths (`app/web-next/lib/localization/job.ts`).
- **Dev DB `localized_content` en/ja backfill**: a gitignored sqlite backup was taken and the 10 existing manifest entities (`market_sizing_version` 7, `opportunity_factors` 3; 609 source fields) were backfilled via `localize-backfill.ts` + `job-worker.ts` on the dev DB only (120,000-token per-run cap; model `gpt-6.1-terra` has no price entry so `cost_usd` stays null). Current rows: 609 `ko` source + 609 `en` + 609 `ja`; `locale-coverage.ts --all` passes. No production/live or training database was touched.
- **Localized user-manual captures (`docs/designs/2026-12-21-wiki-localized-captures-design.md`)**: en/ja manual screenshots are stored per locale under `docs/wiki/{en,ja}/images/` with the same 89 filenames as the Korean master (0 failures, 2 documented skips per locale, all captured bytes differ from the Korean UI). `docs/wiki/ko/capture-manifest.json` gains `locales.<en|ja>.captures.<id>` selector/operation overrides (`steps`/`waitFor`/`scrollTo`/`crop`) resolved by `resolveCaptureOperations`; `manual-capture.ts` pins the `NEXT_LOCALE` cookie. `rewriteWikiLinks` adds `?locale=` to non-default image URLs; `GET /api/wiki/images/[file]` serves the requested locale's PNG and falls back through the registry chain (`ja → en → ko`, `en → ko`). The projection sets `captures_pending: true` only when a non-master page references an image missing from its own locale tree, and the wiki viewer shows the `capturePending` notice only for that flag (all en/ja pages are clean today). Docker copies the `ko`/`en`/`ja` image trees; this supersedes only design §9.3's localized-capture deferral.
- **Docs**: `docs/co-newbiz.context.md` locale/status/capture lines refreshed; `docs/context.md` was not modified.

## Verification evidence

- `bun scripts/co-newbiz/check-wiki-nav.ts` — ko/en/ja pass.
- `bun scripts/co-newbiz/sync-wiki-projection.ts --check` — fresh.
- `bun scripts/co-newbiz/wiki-baseline.ts --check` — 0 findings.
- `bun scripts/co-newbiz/wiki-drift-report.ts` — en/ja 37 pages each, 0 missing/stale/orphan, 37 draft per locale.
- `bun scripts/co-newbiz/locale-pack-check.ts` — PASS for ko/en/ja.
- `bun scripts/co-newbiz/locale-coverage.ts --all --db-path db/data/co-newbiz.sqlite` — PASS (10 entities across 34 types; 609 ko + 609 en + 609 ja current rows).
- `bun scripts/co-newbiz/runbook-validate.ts` — OK (20 entries; 7 manuals + 9 runbooks + 4 guidelines).
- `bun scripts/co-newbiz/sync-library-projection.ts --check` — fresh (176 library docs, 20 `ja`).
- `bun scripts/co-newbiz/manual-capture.ts --locale {en,ja} --out-dir docs/wiki/{en,ja} --manifest docs/wiki/ko/capture-manifest.json` — 89 made, 0 failed, 2 documented skips each; 89/89 filenames match ko and no en/ja PNG is byte-identical to its ko counterpart.
- `bun scripts/co-newbiz/sync-wiki-projection.ts --check` — fresh; 0 `captures_pending` pages.
- `bun scripts/validate-md-language.ts` — no language violations.
- `bun scripts/co-newbiz/generate-prompt-registry.ts --check` — fresh.
- `bun scripts/verify-scripts.ts` — all 369 registered scripts verified (existing warnings unchanged).
- `bun run lint:i18n` — PASS (3 locales, 0 jargon/union/format/prompt-literal findings; baseline 909 lines / 133 files unchanged).
- `bun run typecheck:web` / `bun run typecheck:core` — clean.
- `bun scripts/audit.ts --spec-evidence-enforce` — all checks passed.
- Targeted unit suites: wiki projection/detail/locale/API/viewer/nav/drift/pack/locale-pack-check, dockerfile config/imports, capture-training, i18n parity/negotiation/registry/namespace, glossary locales/form/term, localization coverage/sync/drain/read/enqueue, localization job/validator/prompt tests, library locales/runbook registry, locale-coverage, sync-locales, request-locale, me-preferences, multilingual s9–s12 routes — all pass.

## Known residual and pending items

- **Wiki translations are AI-authored drafts** (`review_status: draft`, translator `claude-sonnet-5-5 (AI draft)`); human final review (`docs-writer` + `i18n-specialist` → human) is the publication step per design §9.5. Draft pages are served with the localized draft badge, and `wiki-drift-report.ts` will flag stale pages when the Korean source changes.
- **Localized screenshot captures** are now stored per locale (`docs/wiki/{ko,en,ja}/images`) and served by locale; a page whose localized image is missing still falls back to the Korean master with the `capturePending` notice. Captures remain seeded-demo static PNGs, not live user-data screenshots.
- **Residual items / policy decisions**: `ja.eagerLocalization` remains off until the owner confirms the budget (OD-1); training scenario narrative seeding into `localized_content` remains `localized_rows: 0` (later training-design phase); wiki en/ja pages remain AI-authored drafts pending human final review; deterministic Korean remains in the shrink-only i18n-lint baseline (909 lines / 133 files; no new entries). `U-20261220-002` was completed upstream (workspace homoglyph-helper fix, PR #2687); the current wiki/ja and Japanese docs scan clean.
