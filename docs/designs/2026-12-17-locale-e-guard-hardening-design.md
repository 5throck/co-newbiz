---
title: Locale batch E — guard hardening: parity guards, widened i18n-lint, onError diagnostics and registry dedup
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale batch E — guard hardening

## Requirements

- Extend catalog parity guards beyond key-tree mirroring and non-empty values: enforce placeholder sets/names, rich-text tag structure, ICU select/plural structure, Hangul leaks in non-master catalogs, identical untranslated master/non-master values (allowlisted endonyms/proper names), and iterate registry locales from `app/web-next/i18n/locales.json`.
- Widen `i18n-lint` scan coverage beyond `app/web-next/{app,components,lib,i18n}` to `app/web-next/middleware.ts`, `db/lib/**`, `scripts/co-newbiz/jobs/*`, `mcp/**` (TS/JS/MJS; Python stays out of scope as analytical/report domain data), and add an English-literal heuristic for literal JSX `title`/`aria-label`/`placeholder`/`alt` attributes with a shrink-only baseline.
- Replace the silent `onError() {}` in `app/web-next/i18n/request.ts` with a non-throwing diagnostic (`console.warn` once per distinct key/code per request, no secrets/PII) and test it.
- Deduplicate UI-locale lists/branches where mechanically safe via registry helpers (`pickLocalizedValue`, registry locale list, `intlTag`, registry-derived `LOCALES`); keep search-language, glossary term-language, stored `name_ko/name_en` pairs, library `lang` pairs and taxonomy labels as documented intentional two-language domain schemas.
- Keep default ko/en behavior unchanged; keep prompt-literal 0 / empty allowlist, locale-format 0, locale-jargon 0, Artifact/ADR rules (ADR-0230/ADR-0184 cover; no new migration/ADR); update tests/docs/CHANGELOG/VERSION_MANIFEST/SCRIPTS.md.

## Implementation

### Parity guard (`tests/unit/i18n-parity.test.ts`, `scripts/co-newbiz/i18n-parity-allowlist.json`)

- `catalogParityIssues` now uses the formatjs ICU AST (same engine as next-intl) to compare placeholder names, rich-text tag open/close structure, ICU select option sets and plural presence/exact `=N` branches; plural category branches may differ by locale (ko `other` vs en `one/other`).
- Non-master catalogs must not contain Hangul outside endonym allowlist entries; identical values between master and non-master must be language-neutral (symbols/acronyms/placeholder-only) or allowlisted with a reason. The allowlist contains 59 known legacy identical English values deferred to batch F, 2 endonyms, and 7 known ko-simple-placeholder vs en-ICU-plural legacy shapes.
- The injected ja third-locale test proves every guard (key tree, placeholders, tags, ICU structure, Hangul, identical values) applies to new registry locales with no code edit.

### i18n-lint v1.3.0 (`scripts/co-newbiz/i18n-lint.ts`)

- Scan roots widened to `app/web-next/app`, `components`, `lib`, `i18n`, `db/lib`, `scripts/co-newbiz/jobs`, `mcp`, plus `app/web-next/middleware.ts`; extensions `.ts/.tsx/.js/.mjs/.cjs`; skips node_modules/.next/dist/coverage, generated, declaration and test files; locales dir excluded. Documented Python exclusion (JS/TS-aware comment stripping and report/domain data).
- `LOCALES` is derived from `app/web-next/i18n/locales.json` (non-retired) instead of hard-coded `["ko","en"]`; dynamic-key coverage uses it.
- New check 4: `findEnglishUiLiterals` AST-scans app/web-next/{app,components} TSX for literal JSX `title`/`aria-label`/`placeholder`/`alt` natural-language English phrases; ignores URLs, emails, enum chains, identifiers, format examples, expressions, tests/generated and `data-i18n-exempt` subtrees. Shrink-only `i18n-lint.english-baseline.json` records 1 finding (`components/admin/console/NotificationFilters.tsx`).
- `--update` now refuses to add a file or raise a count (shrink-only) for both baselines; `buildBaseline`, `buildEnglishBaseline`, `shrinkOnlyRefusal` exported. The Korean baseline scope expansion records **1035 lines / 140 files** (from 902/127) as a one-time widened-scope baseline; subsequent extraction batches may only shrink it.

### onError diagnostics (`app/web-next/i18n/diagnostics.ts`, `request.ts`)

- `createI18nErrorLogger(locale)` returns a non-throwing `onError` handler that emits a structured `console.warn` (`[i18n] CODE locale=… detail=…`) once per distinct `(code, detail)` pair per logger instance, capped at 25 warnings, with control characters stripped and detail bounded to 240 chars. `request.ts` wires `onError: createI18nErrorLogger(locale)`.

### Registry deduplication

- `i18n/config.ts`: new `pickLocalizedValue(locale, values, config)` follows the registry fallback chain then `defaultLocale`/`masterLocale`; used by `TargetScopeEditor` (region/country labels), `SourceDomainsSection` (category labels), `OpsSections` (retention table labels/descriptions), `review-display` (`BUCKET_TITLE` built from registry locales), and `gate-integrity-kpis-view` (library doc-pair selection map; unknown locales fall back to default).
- `s1-search-locale.ts` exports `SEARCH_LANGUAGES`, `SearchLanguage`, `isSearchLanguage` and `marketGeographyForSearchLanguage`; `s1-query-expansion.ts`, `s1-reference-resolver.ts` and `market-sizing-pipeline.ts` reuse them (search language stays separate from UI locale by design).
- `lib/schedule/cron-locale.ts` (`cronstrueLocale`) replaces three hard-coded `locale === "en" ? "en" : "ko"` branches; `ScheduleCronQuickPicker` uses `intlTag` for the ko value-first order.
- `lib/format.ts` and `lib/deal-period.ts` default to registry `defaultLocale`; `master-data-view.ts` passes the locale through instead of hard-coded `"ko"`; `lib/dry-run.ts` and `dry-run-ui-lib.ts` derive the compare pair from registry order; `db/lib/notify/locale.ts` derives its default from the registry (static catalog map documented for bundled JSON).
- Intentional two-language schema surfaces kept and documented: library document `lang` (`app/library/page.tsx` `LangFilter`, `lib/library.ts`), glossary field keys (`components/admin/console/GlossarySections.tsx`), segment/region taxonomy `labels: {ko,en}` data, stored `name_ko/name_en` columns, search-language modules, and notify static catalog imports.
- Locale-union baseline reduced from **18 findings / 13 files to 5 findings / 3 files** (`app/web-next/app/library/page.tsx`, `GlossarySections.tsx`, `lib/library.ts`).

## Tests

- `tests/unit/i18n-parity.test.ts`: guard fixtures (placeholder rename, rich tags, select options, plural/simple drift, `=N` branch, Hangul leak, identical value, language-neutral identical values, allowlist hygiene) plus third-locale enforcement for every guard.
- `tests/unit/i18n-lint-coverage.test.ts`: widened roots/middleware coverage, registry-derived `LOCALES`, English-literal positive/negative fixtures (`data-i18n-exempt`, technical placeholders, expressions), shrink-only refusal.
- `tests/unit/i18n-missing-message-log.test.ts`: `console.warn` spy for missing translation once per key, distinct keys/cap, never-throws/throwing sink, sanitization, request wiring.
- `tests/unit/i18n-locale-registry.test.ts`: `pickLocalizedValue` fallback chain including injected ja and base tag, `cronstrueLocale` mapping.
- Updated source pins: `tests/unit/schedule-cron-picker.test.ts`, `tests/unit/admin-schedule-panel.test.ts`.

## Verification

- `bun run lint:i18n`: i18n-lint PASS — 1464 files scanned, 1035 Korean lines / 140 baseline files (scope-expanded from 902/127; shrink-only thereafter), 0 violations; dotted-keys 0; dynamic-keys 0; english-literals 1 finding / 1 baselined file, 0 violations; locale-jargon 0; locale-union 5 findings / 3 files (from 18/13); locale-format 0; prompt-literal 0 / empty allowlist.
- `bun run typecheck:core`, `typecheck:web`, `typecheck:baseline`: clean (61 baselined errors, no new errors); `bun run design:lint`: no violations; `bun scripts/eval/inventory.ts`: OK (45 files); generators `--check` and `bun scripts/audit.ts` verified; full unit suite passed: **802 files / 10,657 tests** (0 failed).
- No migration, no new ADR, no API contract change. Remaining batch F: catalog quality `(s)` suffixes, positional `{pN}` placeholders, known legacy identical English values in `i18n-parity-allowlist.json`, and remaining documented two-language duplication.
