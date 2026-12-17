---
title: Locale formatting batch C — locale-aware formatters, collator sorting and formatting lint
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale formatting batch C — locale-aware formatters, collator sorting and formatting lint

## Requirements

- Route all user-visible number, percentage, date, currency and display-name sorting through the locale registry (`app/web-next/i18n/locales.json` / `intlTag`) and `lib/format.ts`. Never depend on the browser/host default locale.
- Make `formatPct`/`pctPoints` locale-aware via `Intl.NumberFormat` while preserving the project two-decimal standard (`PCT_DECIMALS = 2`) and the byte-identical ko rendering.
- Add explicit-locale helpers for fixed decimals, currency and display-name collation (`formatFixed`, `formatCurrency`, `localeCollator`, `compareLocalizedText`).
- Remove hard-coded `ko-KR`/`en-US` display tags and bare `toLocale*String()` / `toLocaleString(undefined, …)` calls outside the search-language data module, passing the UI/request locale instead.
- Sort user-visible display names with the per-locale collator; leave id/key/date sorts unchanged.
- Replace remaining inline Korean unit suffixes in display formatters with catalog-backed, locale-aware output (ko preserved, English units in en).
- Add a shrink-only lint (`locale-format-lint.ts`) wired into `lint:i18n` that forbids new hard-coded tags and browser-default formatting calls.
- Keep the existing formatting behavior for default ko (eok/jo/baekman and year/month conventions) and tests green; no migration, no new ADR, no API contract change.

## Implementation

### Core helpers (`lib/format.ts`)

- `formatPct(value, { unit, signed, suffix, locale })` formats the scaled value with `Intl.NumberFormat(intlTag(asLocale(locale)), { minimumFractionDigits: PCT_DECIMALS, maximumFractionDigits: PCT_DECIMALS, useGrouping: false })`; negative-zero normalization, signed prefix, `%`/`%p`/empty suffix and `PCT_EMPTY` behave as before. `pctPoints` forwards options; `formatBp` accepts an explicit locale.
- Added `formatFixed(value, decimals, locale, opts)`, `formatCurrency(value, currency, locale, opts)`, and a cached `localeCollator(locale, opts)` / `compareLocalizedText(a, b, locale, opts)` built on `Intl.Collator(intlTag(...))`.
- `formatKrwMillions` uses `formatNumber(…, "ko")` inside the ko branch; `formatDate`, `formatDateTime`, `formatDateTimeHm`, `formatNumber`, `formatInteger`, `formatPercent` remain explicit-locale helpers. Unknown locale codes fail closed to ko through `asLocale`, preserving the registry contract.

### Call sites

- All 17 bare `toLocale*String()` calls (ReviewBuckets, DecisionTab, marketFormat, SizingMarketTabs, EntryMarketDerivationPanel, TargetScopeEditor, useAdminActions, AuditSection, ValuationMethodology, ParamsPanel, TargetCostingPanel, synthetic-value) now pass `useLocale()` / explicit locale through `formatNumber`, `formatInteger` or a locale-aware helper. `TargetCostingPanel`'s `toLocaleString(undefined, …)` browser-default call is gone.
- Hard-coded `ko-KR`/`en-US` tags removed from 22 display files: `format.ts`, `deal-period.ts`, `master-data-view.ts`, `statement-provenance-view.ts`, `s5-linkage-labels.ts`, `flows-view-lib.ts`, `playwright-search.ts` (fallback uses `DOMESTIC_LOCALE`), company pages, proposal confirm, comp-parity, pmi, WACC panels, FinancialAnalysisPanel, GreenfieldStage, PostManagementPanel, CapabilityJudgementDialog, ProfileFinancialsTab, S8InvestUncertaintyBlock, CapexTrancheTable, InvestmentSummaryCharts, DealStructureStage, RoicWaterfallChart, S5ConnectBlock, SizingMarketTabs/SizingCharts/marketFormat, ev-band recommendation prompt, and others. `lib/s1-search-locale.ts` stays allowlisted as search-language profile data (Serper `gl`/`hl`, Playwright locale), not a UI display locale.
- Display-name sorting uses the locale collator: IndustryChainGraph (`name_ko`), capability-holding-context (`company_name`, locale threaded from the holding-check route's `outputLocale`), interview-triangulation (`claim`, locale parameter), portfolio-overlap (industry name/key label, `locale` input field), and deal-period's board collator (via `localeCollator`). Id/key/date/hash sorts are unchanged (brownfield eval input hash ordering, flow keys, revisions, field paths, ISO dates).
- Remaining Korean unit suffixes in display helpers moved to root `format.*` catalogs (ko/en parity): `format.krwMValue` (`{value} million KRW`, ko baekman-won), `format.krwEokValue` (`{value} ×100M KRW`, ko eok), `format.amountUnit.*` (won / thousand won / million won / 100M won and fx labels), `format.monthsValue`. Wired into `capability-cost-lines.ts` (`formatKrwM`, `formatEok`, `amountUnitLabel`), `staffing-plan.ts` (`formatStaffingKrwM`), `capability-judgement-view.ts` (`buildJudgementDetail` months), and `npv-format.ts` (`fmtNpvEok` uses `formatKrwMillions` compact English for non-ko).

### Lint guard (`scripts/co-newbiz/locale-format-lint.ts` v1.0.0)

TypeScript compiler-API scan of `app/web-next/{app,components,lib}` (generated/tests excluded) with two rules: `locale-tag` (string/template literals `ko-KR`/`en-US`) and `browser-default-format` (`toLocaleString`/`toLocaleDateString`/`toLocaleTimeString` with no argument or `undefined` first argument). Exempt: `app/web-next/i18n/` and the `lib/s1-search-locale.ts` search-language allowlist. Shrink-only baseline `locale-format-lint.baseline.json` (`--update` refuses additions/raises), `--json` output, wired into `lint:i18n` and `lint:locale-format`, registered in `scripts/SCRIPTS.md` and `docs/VERSION_MANIFEST.md`, covered by `tests/unit/locale-format-lint.test.ts`.

### Tests

- `tests/unit/locale-format-batch-c.test.ts` — formatPct two-decimal/ko/en/sign/suffix/fallback, formatFixed/formatCurrency/formatDate/formatDateTime, locale registry tag mapping, collator sorting/caching and locale-accepting display sort sites, ko-preserved and English unit formatters (`formatKrwM`, `formatEok`, `amountUnitLabel`, `formatStaffingKrwM`, `fmtNpvEok`, `formatSiFactor`, judgement months), and a StatementProvenanceTable render with explicit locale.
- `tests/unit/locale-format-lint.test.ts` — positive/negative detector fixtures, exemptions, shrink-only baseline.
- Updated source-reading expectations in `tests/unit/greenfield-investment-save.test.ts` and `tests/unit/capability-ai-sources.test.ts`.

## Verification

- `bun run lint:i18n` — i18n-lint 902 Korean lines in 127 files (from 909/128, shrink-only), locale-union 18 findings in 13 files (from 20/14), locale-format-lint 0 findings (empty baseline), locale-jargon 0, prompt-literal 0 findings / empty allowlist.
- `bun run lint:prompts` 0; `bun run design:lint` no violations; full unit suite 798 files / 10,615 tests passed; typecheck core/web/baseline clean; generators `--check` and `bun scripts/audit.ts` verified.
- No migration, no new ADR, no OpenAPI/API change.
