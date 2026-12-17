---
title: Locale batch G — positional {pN} placeholder rename (admin/ops batch)
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale batch G — positional `{pN}` placeholder rename

## Requirements

- Implement the deferred follow-up from batch F (design `2026-12-17-locale-f-catalog-quality-design`, ADR-0230 / design `2026-12-16-llm-output-locale` §11.4): rename positional `{p1}..{p8}` placeholders to semantic names in both catalogs and every call site/test, preserving placeholder count, ICU structure (plural/select), ko/en parity and rendered behavior exactly.
- Freeze a key→semantic-name map per namespace from call-site context and land in namespace-sized batches. This PR delivers the first coherent batch — **admin/ops namespaces** (`admin.actions`, `admin.connectedApps`, `admin.data`, `admin.glossarySection`, `admin.governance`, `admin.list`, `admin.masterData`, `admin.ops`, `admin.sourceDomains`, `admin.systemMode`, `admin.users`, `admin.watches`).
- Build a deterministic, reviewable migration tool (`scripts/co-newbiz/migrate-positional-placeholders.ts`) and retain the frozen map (`scripts/co-newbiz/placeholder-renames/admin-ops.json`) for future batches; the tool rewrites catalogs, production call sites (scope-aware TypeScript AST) and test expectations, with `--write` / `--check` modes.
- No allowlist additions; no migration, no new ADR, no OpenAPI/API/schema change; prompt-literal stays 0/empty allowlist; i18n-lint baselines unchanged/shrink-only.
- Record migrated vs remaining counts for follow-up batch G agents.

## Implementation

### Scope — batch G1 (admin/ops)

- **88 catalog keys** in both `app/web-next/locales/ko.json` and `en.json` (**109 positional placeholder occurrences per catalog**, 88/88 keys matched in both) migrated from `p1..p4` to semantic names frozen from call-site context (`user`, `job`, `table`, `code`, `count`, `app`, `connections`, `name`, `domain`, `policy`, `basis`, `months`, `handling`, `files`, `terms`, `candidates`, `field`, `value`, `term`, `entryField`, `key`, `file`, `alias`, `missing`, `supersededBy`, `added`, `superseded`, `updated`, `unchanged`, `mode`, `id`, `watch`, `rule`, `enabled`, `total`, `error`, `minutes`, `hours`, `filename`, `at`, `field`, `usage`, `label`, `password`, `count`, …). The three catalog keys with no remaining call site (`admin.actions.issuedKindToken`, `admin.data.termCreatedNotice`, `admin.users.roleChangeAria`) are mapped from their historical call-site semantics (`user`/`label`, `key`/`file`, `user`).
- **111 call-site parameter bindings** rewritten across **18 production source files** (`app/web-next/components/admin/**`, including the dynamic `validationErrorText` call in `SourceDomainsSection.tsx` handled by an explicit `dynamicCallSites` override for `admin.sourceDomains.errDomainInvalid`'s `errorParam`), plus **28 test expectation edits** across 5 test files (source-reading regex/string snippets and literal catalog values) and 1 representative plural-test tuple update (`tests/unit/i18n-plural-quality.test.ts`, `p1` → `count`).
- No positional `{pN}` placeholders remain in any `admin.*` key in either catalog. The 4 non-positional percentile-name keys (`payload.s8.invest_uncertainty.total`, `payload.s8.bc.summary.distribution.npv`, `payload.s8.bc.summary.risk.downside_stress`, `payload.report.npv_line` with `{p05}`/`{p50}`/`{p95}`) are intentionally untouched and excluded from the batch.
- ICU plural/select structure preserved: e.g. `admin.connectedApps.userCount` ko `{count, plural, other {#명}}` / en `{count, plural, one {# user} other {# users}}`; `admin.connectedApps.stoppedToast` `{app}` + `{connections, plural, …}`; `admin.watches.rulesCount` `{enabled} / {total}`.

### Migration tool

- `scripts/co-newbiz/migrate-positional-placeholders.ts` v1.0.0:
  - loads the frozen map JSON; validates namespaces and placeholder names;
  - rewrites both catalogs only for mapped keys, preserves 2-space JSON formatting, and proves structural reversibility (reversing the semantic names back to `pN` yields the byte-identical old value) plus placeholder count/kind parity;
  - rewrites production call sites through the TypeScript compiler API with scope-aware `useTranslations` / `getTranslations` binding resolution (multiple translator identifiers per file, multi-line object literals, shorthand, `as never` wrappers, explicit `dynamicCallSites` for non-literal key expressions);
  - rewrites `tests/**` source-reading expectations: embedded `t("leaf", { pN: ... })` snippets in regex/string literals resolve by batch leaf name; catalog literal values resolve only against mapped keys the same test file references (exact or unique-substring match, uniform mapping required), preventing edits to unrelated synthetic fixtures;
  - default is dry run; `--write` applies; `--check` verifies the migrated state (zero pending rewrites, no unresolved call sites, mapped keys carry the mapped placeholder names and migrated namespaces carry zero positional placeholders); fails loud on unresolved call sites or missing mappings.
- Map file `scripts/co-newbiz/placeholder-renames/admin-ops.json` is retained; future batches add sibling files (`<batch>.json`) with the same schema. Registered in `scripts/SCRIPTS.md`; VERSION_MANIFEST regenerated.

### Remaining batch G work (follow-up)

Totals at batch F: **681 keys / 908 occurrences per catalog** (532 keys p1-only, 106 p1+p2, 36 3+, plus the 4 excluded percentile-name keys). After this PR:

| Namespace group | Keys | Occurrences/catalog | Status |
|---|---:|---:|---|
| `admin.*` | 88 | 109 | **done (G1)** |
| `pages.*` (flows 42, projects 25, connectedApps 20, deals 7, dealStage 5, brownfieldTargetDetail 5, opportunityDetail 5, dealOverview 2) | 111 | 131 | remaining |
| `components.*` (brownfieldTarget 29, capabilityJudgement 23, ourCompany 18, targetScope 10, segmentRemapDialog 9, entryMarketContext 8, gateDecision 6, entryMarketDerivationPanel 3, financialAnalysis 3, driverLinks 2, s5Linkage 2, capabilityAttainability 1) | 114 | 161 | remaining |
| `stages.s1`–`s5` (s1 52/73, s2 5/8, s3 32/44, s4 13/15, s5 41/47) | 143 | 187 | remaining |
| `stages.s6`–`s12` (s67 19/28, s8 92/148, s9 22/27, s10 14/19, s11 47/62, s12 16/19) | 210 | 303 | remaining |
| small namespaces (`s1Reference` 6/6, `market.sizing` 5/6, `common` 4/5) | 15 | 17 | remaining |
| **remaining total** | **593** | **799** | |

`payload.*` has 0 positional `pN` keys (its 4 keys use percentile names and stay excluded).

## Tests

- New `tests/unit/i18n-positional-placeholders.test.ts` (5 tests): map coverage in both catalogs with exact semantic placeholder names and no positional placeholders; migrated admin namespaces carry zero positional placeholders while the 4 percentile-name keys stay untouched; ICU plural structure preserved; admin components/tests carry no `{ pN: }` bindings; representative migrated admin keys render in ko/en via `IntlMessageFormat` (`userCount`, `stoppedToast`, `dupItem`, `policySummary`, `errDomainInvalid`, `runNowLanded`).
- Updated source-reading/catalog expectations in `admin-connected-apps-panel.test.ts`, `admin-schedule-panel.test.ts`, `admin-source-domains-ui.test.ts`, `admin-watches-panel.test.ts`, `schedule-cron-picker.test.ts`; plural representative tuple in `i18n-plural-quality.test.ts`.
- Existing parity guard (`i18n-parity.test.ts`) passes unchanged (placeholder names match across ko/en; no allowlist additions); `scripts/co-newbiz/i18n-parity-allowlist.json` unchanged (2 Hangul endonyms, 7 identical values, empty `icuShape`).

## Verification

- `bun scripts/co-newbiz/migrate-positional-placeholders.ts --map scripts/co-newbiz/placeholder-renames/admin-ops.json --check` — passed (catalogs + call sites fully migrated, 0 pending rewrites / 0 unresolved).
- `bun run lint:i18n` — PASS: i18n-lint 1472 files / 1035 Korean lines across 140 baseline files (0 violations, 0 shrink), dotted/dynamic 0, english-literals 1/1 baselined, locale-jargon 0, locale-union 1 finding / 1 baselined file, locale-format 0, prompt-literal 0 / empty allowlist.
- `bun run lint:prompts` — 0 findings / empty allowlist.
- `bun run typecheck:core`, `bun run typecheck:web`, `bun run typecheck:baseline` — verified (61 baselined errors, no new errors).
- `bun run design:lint` — no violations; `bun scripts/eval/inventory.ts` — LLM call-site inventory OK (45 files); generators/projections fresh; `bun scripts/audit.ts` — all checks passed (Biome profile gate clean over scripts with Biome 2.6.11).
- Full unit suite: **809 files / 10,710 tests passed** (0 failed), including `tests/unit/i18n-positional-placeholders.test.ts` (5 tests) and the updated admin/schedule/cron/plural suites.
- No migration, no new ADR, no OpenAPI/API/schema change.
