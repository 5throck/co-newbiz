---
title: Locale batch D — bilingual glossary fallback and recipient-locale notifications
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale batch D — bilingual glossary fallback and recipient-locale notifications

> **Amendment note (2026-12-19)**: the glossary deferral in this design ("do not translate glossary content", Korean-only glossary data and the Python glossary appendix deferral) is superseded by `docs/designs/2026-12-19-multilingual-coverage-design.md` / ADR-0236 — the glossary moves to locale maps with all 118 terms translated and reviewed for en/ja and the Python glossary appendix is localized. The recipient-locale notification work in this design stands unchanged.

## Requirements

- Implement batch D of the i18n audit under ADR-0230 / design `2026-12-16-llm-output-locale`: Q7 default `ko`, Q8 reports built from stage payloads follow the output locale, document bodies stay under ADR-0108.
- Glossary terms carry Korean definitions only (`definition_ko`, `why_it_matters_ko`; no English fields in `glossary/_schema.yaml` or `lib/glossary.ts`). Do not fabricate English definitions, translate glossary content, or change stored glossary data. In a non-Korean UI show an honest localized fallback notice, tag the Korean body with `lang="ko"` for assistive technology, lead with the localized term name, and avoid the misleading `ko (en)` / duplicate `X (X)` label.
- Notification jobs (`notify.digest`, `notify.deliver`) must resolve the recipient locale from `app_user.preferred_locale` (migration 0225), validated against `app/web-next/i18n/locales.json`, falling back to the registry default (`ko`, Q7). Jobs never read the browser cookie. Subject, body, severity labels, action labels and footers render from shared locale catalogs; existing Korean output, MNPI content rule and secret scrubbing stay unchanged.
- Report composer/export: verify the PR 16b locale wiring (compose route resolves request locale; deterministic headings/labels from `payload.report.*`; exports render the produced markdown). Document the Python glossary appendix deferral if still impractical.
- No migration, no new ADR, no API schema/OpenAPI change; keep prompt-literal 0, locale-format-lint 0, i18n-lint shrink-only and the glossary drift ceiling at 217.

## Implementation

### Glossary fallback (`components/GlossaryTerm.tsx`, `app/glossary/page.tsx`)

- Catalog keys ko/en: `components.glossaryTerm.koreanOnlyNotice` and `pages.glossary.koreanOnlyNotice` (en: "English definition is not available — showing Korean."; ko: the Korean equivalent stating that the English definition is not yet available and the Korean definition is shown).
- `GlossaryTermPopover` (exported for the locale render tests) reads `useLocale()` and compares with the registry `masterLocale` from `i18n/config.ts` (no closed `"ko"|"en"` union or literal comparison). In a non-source locale it shows the notice, orders names with the English term first and the Korean term second (wrapped in `lang="ko"`), and tags `definition_ko` / `why_it_matters_ko` with `lang="ko"`. `dedupTermNames` prevents `WACC (WACC)`; the Korean UI keeps Korean-first order and shows no fallback notice.
- `/glossary` detail panel applies the same notice + `lang="ko"` to its definition and rationale sections.
- `.glossary-fallback-note` is added to `app/styles.css` using semantic tokens only.

### Notification locale (`db/lib/notify/locale.ts`, `db/lib/notify/email.ts`, `notify.deliver`, `notify.digest`)

- New `db/lib/notify/locale.ts` v1.0.0 imports the locale registry JSON and the shared `locales/ko.json` + `locales/en.json` catalogs as data (no next-intl, no `app/web-next/lib` import). It exports `defaultNotifyLocale`, `resolveNotifyLocale` (unknown/empty/retired values fall back to the registry default; preview locales accepted), `notifyMessage` (dotted catalog key lookup with registry fallback chain and master-catalog fallback, simple `{name}` formatting), `notifySeverityLabel`, `formatNotifyMessage`, and `resolveRecipientLocale(db, userId)` (reads `app_user.preferred_locale`; missing/absent user, missing column or DB error fall back to `ko`).
- Shared catalogs add `notifications.severity.*` (ko keeps the existing Korean severity labels for opportunity/warning/urgent/info/ops; en renders Opportunity/Warning/Urgent/Info/Ops) and `notifications.email.*` + `notifications.digest.*` for subjects, severity/trigger/project prefixes, digest item/project suffixes, action labels and MNPI footers. Both locales have identical key trees and ICU placeholder names (`tests/unit/i18n-parity.test.ts`, `tests/unit/i18n-audit.test.ts`).
- `db/lib/notify/email.ts` v1.1.0 removes the hard-coded Korean/English template branches and the closed `locale?: "ko" | "en"` union (`locale?: string`, resolved via the registry). `renderEmailBody` renders subject/text/html from `notifications.email.*` in the resolved locale, preserving the existing ko/en bytes, HTML escaping and MNPI-only NotifyView contract.
- `scripts/co-newbiz/jobs/notify-deliver.ts` v1.2.0 resolves the recipient locale per due row and passes it into `buildNotifyView(db, row, locale)`; webhook output is unchanged (channel-level, English format).
- `scripts/co-newbiz/jobs/notify-digest.ts` v1.1.0 removes its Korean-only `SEVERITY_LABEL` map and renders the digest email in the recipient's resolved locale (`renderDigestEmail(items, locale?)`; subject/heading/intro/item line/project suffix/severity/Open/action and MNPI footer from `notifications.digest.*`). Existing Korean digest wording and one-email-per-recipient/shared-digest-ULID behavior are preserved.

### Report composer / export verification

- `app/web-next/app/api/projects/[id]/reports/compose/route.ts` resolves the request locale via `resolveRequestLocale` and passes `outputLocale` to `composeProjectReport`; `lib/report-composer.ts` (PR 16b) renders title, meta, section names, headings and body lines from `payload.report.*` in ko/en. Snapshot creation (`POST /api/projects/[id]/reports`) and download (`GET .../render/[format]`) pass the generated localized markdown to the shared Python docx/pdf/hwpx renderers, which consume markdown and have no locale parameter. No Korean-only heading remains on the en path; no change was needed in the report composer/export routes.
- The Python report renderer's auto glossary appendix (`python/report/glossary_appendix.py`) still reads the Korean glossary definitions (`definition_ko`/`why_it_matters_ko`) and has no locale parameter; its localization remains deferred (documented follow-up, consistent with ADR-0108 glossary-content deferral and the PR 16b deferral note).

## Tests

- New `tests/unit/glossary-term-locale.test.ts`: en popover shows the localized notice, English-first term name, `lang="ko"` body, no misleading `ko (en)` order; ko popover shows no notice; duplicate identical names render once; missing English name falls back with notice; both catalogs carry non-empty notice and en has no Hangul.
- New `tests/unit/notify-locale.test.ts`: registry locale resolution (valid/unknown/missing/retired/preview/injected default), `resolveRecipientLocale` DB lookup and error fallback, catalog lookup/fallback chain/placeholder formatting, severity labels, `renderEmailBody` en (no Hangul) and ko wording, invalid-locale fallback, `renderDigestEmail` en (no Hangul) and ko wording.
- Updated `tests/unit/notify-delivery.test.ts`: `insertUser` supports `preferred_locale`; immediate email and digest integration tests cover en recipients (English, no Hangul in subject/text/html), ko recipients and missing preference (default ko). Existing ko default assertions stay green.
- Updated `tests/unit/i18n-catalog-gaps.test.ts`: pinned `pages.glossary.koreanOnlyNotice` extraction key.

## Verification

- `bun run lint:i18n`: i18n-lint 902 Korean lines in 127 files (unchanged, shrink-only), locale-jargon 0, locale-union 18 findings in 13 files (unchanged), locale-format-lint 0, prompt-literal 0 / empty allowlist.
- `bun test tests/unit/i18n-audit.test.ts`: glossary drift ≤ 217 (unchanged ceiling), catalog parity/ICU/Hangul-free en pass.
- `bun run typecheck:core` / `typecheck:web` / `typecheck:baseline`, `bun run design:lint`, generators `--check`, `bun scripts/audit.ts --spec-evidence-enforce` verified; full unit suite passed: 800 files / 10,633 tests.
- No migration, no new ADR, no OpenAPI/API contract change, no glossary content change. Remaining audit batches: E guard hardening, F catalog quality/locale registry duplication.
