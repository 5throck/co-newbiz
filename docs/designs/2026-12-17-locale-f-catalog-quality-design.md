---
title: Locale batch F — catalog quality: plural/(s) cleanup, allowlist shrink, primaryCagr fix and locale-union shrink
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale batch F — catalog quality and remaining locale duplication

## Requirements

- Implement batch F of the i18n audit under ADR-0230 / ADR-0184 / design `2026-12-16-llm-output-locale` §11.4 and the batch E follow-up list.
- Remove every English `(s)` suffix from the catalogs and convert English count/noun templates to proper ICU plural/select syntax (or natural invariant phrasing for suffix fragments), preserving Korean wording and behavior. Both catalogs must keep identical placeholder names and ICU argument kinds.
- Resolve the legacy `i18n-parity-allowlist.json` exceptions: convert the 7 ko-simple-vs-en-plural ICU shape entries to matching ICU plurals, translate the 59 identical English master values, and keep only intentional language-neutral tokens/endonyms/proper names with reasons. Fix `market.sizing.pinning.primaryCagr` (Korean catalog carried an English-only value).
- Remove mechanical UI-locale duplication where registry helpers/types can replace hardcoded locale values without schema redesign; document the intentional two-language domain schemas. Keep `locale-union-lint` and parity allowlists shrink-only.
- Positional `{pN}` placeholder renaming (681 keys / 908 placeholder occurrences) is split to a follow-up batch G so this PR stays a complete, reviewable catalog-quality change; record the exact counts, call-site footprint and deterministic migration plan.
- No migration, no new ADR, no API/OpenAPI/schema change. Keep prompt-literal 0 / empty allowlist, locale-format 0, locale-jargon 0; update CHANGELOG, design/spec records, architecture notes and tests.

## Implementation

### Plural quality and `(s)` removal (`app/web-next/locales/en.json`, `ko.json`)

- All **115** English `(s)` values resolved (`(s)` occurrences in ko/en: **115/0 → 0/0**). Inline-count keys (70) became ICU plural messages in both catalogs; English uses `one`/`other`; Korean keeps its wording with a CLDR-valid `other` branch (`{count, plural, other {#건}}`), which renders the same count wording. Count keys with two counted placeholders (e.g. `segmentRemapDialog.appliedP1P2`/`summaryP1P2P3P4`, `contract` roles) pluralize each counted placeholder in both catalogs.
- The 45 suffix-fragment values (e.g. `common.countUnit`, `components.gateDecision.panel.itemS`, `stages.s5.stage.itemSExcludedFromThe`) use natural count-invariant English phrasing (e.g. `total`, `removed from the list on save:`, `excluded from the total`) with the leading spacing JSX requires, since those fragments are emitted adjacent to a separately rendered count; Korean values are unchanged.
- Beyond `(s)`, a targeted count-noun pass converted English count+noun templates to ICU plurals (including `=N`-free one/other forms and Korean `other` parity) and language pluralized English/Korean strings in S1 prose, admin gate-integrity, committee turns/minutes, S3 profile/synergy/requirement, S7 screening/eval and S8/S11/S12 summaries. The English catalog now has **208** ICU plural messages (from 11); all render at `1`/`2` through `IntlMessageFormat` and English wording differs between 1 and 2.
- `test/unit/i18n-plural-quality.test.ts` covers every plural key (1 vs 2 rendering in both locales, no raw ICU braces in Korean), explicit representative renderings, no `(s)` values, neutral fragmentation invariants, and literal baseline ceilings.

### Parity allowlist shrink and leftover fix

- `scripts/co-newbiz/i18n-parity-allowlist.json`: `icuShape` **7 → 0** (the seven legacy ko-simple/en-plural keys now use matching ICU plurals); `identicalValues` **59 → 7** (only `client_id` column id, `English`/`한국어` endonyms, `D-day`, `https://...` placeholder example, `status-chip {p1}` token template, and the `[co-newbiz] {severity}: {title}` subject format remain, each with a reason); `hangulNonMaster` stays 2 endonyms.
- Korean master values that were still English (payload S1 deterministic prose/warnings, committee minutes prose, stage defs/handoff labels, process blocker label, prompt purposes, review gate labels, dry-run markdown header, S5 connect status, valuation methodology template, library read-in-English action, etc.) are now Korean; corresponding expectations were updated in `s1-prose-codes`, `committee-minutes(-v2)`, `committee-brief`, `gate-integrity-p4-wacc`, `locale-residual-bdc`, `review-display`, `gate-*`, `stage-screen-dom-contract` and the S8 copy-path golden.
- `market.sizing.pinning.primaryCagr` ko is now `기본 CAGR` (en `Primary CAGR`).

### Remaining locale duplication

- `locale-union-lint` baseline shrinks **5 findings / 3 files → 1 finding / 1 file**. `app/web-next/app/library/page.tsx` now types `lang` via `LibraryDocSummary["lang"]`, resolves the counterpart label with registry `defaultLocale`, and derives `LangFilter` from the library summary type. `GlossarySections.tsx` reuses the existing `GlossaryIdentityField` type from the allowlisted glossary module. The remaining documented schema pair is `app/web-next/lib/library.ts` (`lang: "en" | "ko"`, stored library document pair language — kept by design). Search-language modules, glossary fields, notify static catalogs and stored `name_ko`/`name_en`/taxonomy pairs remain documented domain schemas. Default `"ko"` fallbacks in legacy view helpers stay master-locale compatibility defaults; no new UI locale unions/comparisons were added.

### Deferred follow-up — positional `{pN}` placeholders (batch G)

- Remaining: **681 catalog keys** in ko and en using `p1..p8` positional placeholders (**908 placeholder occurrences per catalog**; 532 keys use `p1` only; 106 use `p1,p2`; 36 use 3+; plus 4 keys with already-meaningful `{p05}/p50/p95` percentile names that are not positional). Roughly **618 `{ pN: ... }` call-site parameter bindings** across ~247 source/test files (`app/web-next/lib`, `components`, `app`, `tests/unit`, scripts/MCP).
- Plan: (1) freeze a key→semantic-name map per namespace (`count`, `name`, `country`, `mode`, `label`, `amount`, …) from call-site context; (2) deterministic codemod rewrites both catalogs + every call site/test and renders parity via `tests/unit/i18n-parity.test.ts`; (3) land in namespace-sized batches (admin/ops, pages/library/dry-run, components, stages S1–S5, S6–S12, payload prose) with typecheck + unit + i18n-lint green each; (4) no allowlist additions, every rename preserves placeholder count/kinds.
- Progress (2026-12-17, batch G1): **admin/ops namespaces migrated** — 88 keys / 109 occurrences per catalog (111 production call-site bindings across 18 files + 28 test expectation edits + 1 plural-test tuple), deterministic codemod `scripts/co-newbiz/migrate-positional-placeholders.ts` and map `scripts/co-newbiz/placeholder-renames/admin-ops.json` retained; design `2026-12-17-locale-g-positional-placeholders-design`. Remaining after G1: **593 keys / 799 occurrences per catalog**.
- Progress (2026-12-17, batch G2): **pages namespaces migrated** — 111 keys / 131 occurrences per catalog (135 production call-site/param-object bindings across 20 files + 13 test expectation edits across 3 files), map `scripts/co-newbiz/placeholder-renames/pages.json` retained, codemod v1.1.0 adds full dotted key literal + embedded alias support; design `2026-12-17-locale-g-positional-placeholders-design`. Remaining after G2: **482 keys / 668 occurrences per catalog** — components 114/161, stages.s1–s5 143/187, stages.s6–s12 210/303, s1Reference+market+common 15/17; payload has 0 positional keys (4 percentile-name keys stay excluded).
- Progress (2026-12-17, batch G3): **components namespaces migrated** — 114 keys / 161 occurrences per catalog (162 production call-site/param-object bindings across 25 files: 153 AST rewrites + 9 hand-migrated helper/param-object bindings, plus test expectation edits across 6 files), map `scripts/co-newbiz/placeholder-renames/components.json` retained, codemod v1.2.0 adds `ignoreEmbeddedLeaves` + bare-placeholder skip; design `2026-12-17-locale-g-positional-placeholders-design`. Remaining after G3: **368 keys / 507 occurrences per catalog** — stages.s1–s5 143/187 (s1 52/73, s2 5/8, s3 32/44, s4 13/15, s5 41/47), stages.s6–s12 210/303 (s67 19/28, s8 92/148, s9 22/27, s10 14/19, s11 47/62, s12 16/19), s1Reference 6/6, market.sizing 5/6, common 4/5; payload has 0 positional keys (4 percentile-name keys stay excluded).
- Progress (2026-12-18, batch G4): **stages.s1–s5 namespaces migrated** — 143 keys / 187 occurrences per catalog (186 production call-site bindings across 36 files: 171 AST rewrites across 35 files + 15 hand-migrated `SynergyScoreEvidence.tsx` helper-parameter bindings; test expectation edits across 12 test files), map `scripts/co-newbiz/placeholder-renames/stages-s1-s5.json` retained, codemod v1.2.0 unchanged; design `2026-12-17-locale-g-positional-placeholders-design`. Remaining after G4: **225 keys / 320 occurrences per catalog** — stages.s6–s12 210/303 (s67 19/28, s8 92/148, s9 22/27, s10 14/19, s11 47/62, s12 16/19), s1Reference 6/6, market.sizing 5/6, common 4/5; payload has 0 positional keys (4 percentile-name keys stay excluded).
- Progress (2026-12-18, batch G5a): **stages.s67–s8 namespaces migrated** — 111 keys / 176 occurrences per catalog (s67 19/28, s8 92/148; 178 production call-site bindings across 20 files: 171 AST rewrites + 7 hand-migrated helper-parameter bindings in `GoalsPanel`, `TargetCostingPanel`, `ParamsPanel`, `BepAnalysisPanel` and `ValuationMethodology`; test expectation edits across 2 test files), map `scripts/co-newbiz/placeholder-renames/stages-s6-s8.json` retained, codemod v1.2.0 unchanged; design `2026-12-17-locale-g-positional-placeholders-design`. Remaining after G5a: **114 keys / 144 occurrences per catalog** — stages.s9–s12 99/127 (s9 22/27, s10 14/19, s11 47/62, s12 16/19), s1Reference 6/6, market.sizing 5/6, common 4/5; payload has 0 positional keys (4 percentile-name keys stay excluded).

## Tests

- New `tests/unit/i18n-plural-quality.test.ts` (7 tests): no `(s)`, all 208 plural keys render 1/2 in both locales and differ in English, representative explicit strings, S1 web-result/segment plurals, neutral suffix invariants, allowlist budgets + `primaryCagr` fix, shrink-only baseline ceilings.
- New shared test helper `tests/unit/helpers/icu-render.ts` (IntlMessageFormat rendering for catalog tests) used by `greenfield-tabs`, `s6-ai-eval-queue-ui`, `s6-ai-eval-verdict-origin`, `committee-minutes-view`; other affected test expectations updated for translated Korean copy and pluralized English.
- Existing parity guard (`i18n-parity.test.ts`, 15 tests) passes with the narrowed allowlist and empty `icuShape`; lint baselines remain green (i18n-lint **1035 Korean lines / 140 files**, English-literals **1 finding / 1 file**, locale-union **1 / 1**, locale-format 0, prompt-literal 0 / empty allowlist).

## Verification

- `bun run lint:i18n`: PASS — i18n-lint 1464 files / 1035 Korean lines across 140 baseline files, 0 violations; dotted/dynamic 0; english-literals 1/1 baselined; locale-jargon 0; locale-union 1 finding / 1 file (from 5/3); locale-format 0; prompt-literal 0 / empty allowlist.
- `bun run lint:prompts`: 0.
- `bun run typecheck:core`, `typecheck:web`, `typecheck:baseline`: verified.
- `bun run design:lint`: no violations; generators `--check` and `bun scripts/audit.ts` verified.
- Full unit suite: **803 files / 10,664 tests passed** (0 failed), including the new plural-quality suite.
- No migration, no new ADR, no OpenAPI/API schema change. Remaining follow-up: batch G positional placeholder rename (114 keys / 144 occurrences per catalog after G5a) as scoped above.
