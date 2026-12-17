---
title: Locale batch G — positional {pN} placeholder rename (admin/ops + pages batches)
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# Locale batch G — positional `{pN}` placeholder rename

## Requirements

- Implement the deferred follow-up from batch F (design `2026-12-17-locale-f-catalog-quality-design`, ADR-0230 / design `2026-12-16-llm-output-locale` §11.4): rename positional `{p1}..{p8}` placeholders to semantic names in both catalogs and every call site/test, preserving placeholder count, ICU structure (plural/select), ko/en parity and rendered behavior exactly.
- Freeze a key→semantic-name map per namespace from call-site context and land in namespace-sized batches. Delivered batches: **G1 — admin/ops namespaces** (`admin.actions`, `admin.connectedApps`, `admin.data`, `admin.glossarySection`, `admin.governance`, `admin.list`, `admin.masterData`, `admin.ops`, `admin.sourceDomains`, `admin.systemMode`, `admin.users`, `admin.watches`) and **G2 — pages namespaces** (`pages.flows.ledger`, `pages.flows.dryRunSession`, `pages.flows.blueprint`, `pages.flows.graph`, `pages.flows.flowsAdmin`, `pages.flows.runExpansion`, `pages.flows.chips`, `pages.projects.partnership`, `pages.projects.proxyChain`, `pages.projects.milestones`, `pages.deals`, `pages.connectedApps`, `pages.opportunityDetail`, `pages.brownfieldTargetDetail`, `pages.dealStage`, `pages.dealOverview`).
- Build a deterministic, reviewable migration tool (`scripts/co-newbiz/migrate-positional-placeholders.ts`) and retain frozen maps (`scripts/co-newbiz/placeholder-renames/admin-ops.json`, `scripts/co-newbiz/placeholder-renames/pages.json`) for future batches; the tool rewrites catalogs, production call sites (scope-aware TypeScript AST) and test expectations, with `--write` / `--check` modes.
- No allowlist additions; no migration, no new ADR, no OpenAPI/API/schema change; prompt-literal stays 0/empty allowlist; i18n-lint baselines unchanged/shrink-only.
- Record migrated vs remaining counts for follow-up batch G agents.

## Implementation

### Batch G1 — admin/ops namespaces

- **88 catalog keys** in both `app/web-next/locales/ko.json` and `en.json` (**109 positional placeholder occurrences per catalog**, 88/88 keys matched in both) migrated from `p1..p4` to semantic names frozen from call-site context (`user`, `job`, `table`, `code`, `count`, `app`, `connections`, `name`, `domain`, `policy`, `basis`, `months`, `handling`, `files`, `terms`, `candidates`, `field`, `value`, `term`, `entryField`, `key`, `file`, `alias`, `missing`, `supersededBy`, `added`, `superseded`, `updated`, `unchanged`, `mode`, `id`, `watch`, `rule`, `enabled`, `total`, `error`, `minutes`, `hours`, `filename`, `at`, `usage`, `label`, `password`, …). The three catalog keys with no remaining call site (`admin.actions.issuedKindToken`, `admin.data.termCreatedNotice`, `admin.users.roleChangeAria`) are mapped from their historical call-site semantics (`user`/`label`, `key`/`file`, `user`).
- **111 call-site parameter bindings** rewritten across **18 production source files** (`app/web-next/components/admin/**`, including the dynamic `validationErrorText` call in `SourceDomainsSection.tsx` handled by an explicit `dynamicCallSites` override for `admin.sourceDomains.errDomainInvalid`'s `errorParam`), plus **28 test expectation edits** across 5 test files (source-reading regex/string snippets and literal catalog values) and 1 representative plural-test tuple update (`tests/unit/i18n-plural-quality.test.ts`, `p1` → `count`).
- No positional `{pN}` placeholders remain in any `admin.*` key in either catalog. The 4 non-positional percentile-name keys (`payload.s8.invest_uncertainty.total`, `payload.s8.bc.summary.distribution.npv`, `payload.s8.bc.summary.risk.downside_stress`, `payload.report.npv_line` with `{p05}`/`{p50}`/`{p95}`) are intentionally untouched and excluded from the batch.
- ICU plural/select structure preserved: e.g. `admin.connectedApps.userCount` ko `{count, plural, other {#명}}` / en `{count, plural, one {# user} other {# users}}`; `admin.connectedApps.stoppedToast` `{app}` + `{connections, plural, …}`; `admin.watches.rulesCount` `{enabled} / {total}`.

### Batch G2 — pages namespaces

- **111 catalog keys** in both `ko.json` and `en.json` (**131 positional placeholder occurrences per catalog**, 111/111 keys matched in both) migrated from `p1..p4` to semantic names frozen from call-site context: `pages.flows.*` 42 keys (ledger 6, dryRunSession 18, blueprint 7, graph 1, flowsAdmin 1, runExpansion 5, chips 4), `pages.projects.*` 25 (milestones 18, partnership 6, proxyChain 1), `pages.deals` 7, `pages.connectedApps` 20, `pages.opportunityDetail` 5, `pages.brownfieldTargetDetail` 5, `pages.dealStage` 5, `pages.dealOverview` 2. Names include `window`, `count`, `records`, `tokens`, `preference`, `createdAt`, `createdBy`, `calls`, `runs`, `agent`, `grade`, `note`, `sessionId`, `agent`/`hash`, `stage`, `activityId`, `domain`, `duration`, `runId`, `expiresAt`, `tokenCap`, `partner`, `r2`/`correlation`, `error`, `title`, `skippedDetail`, `status`, `category`/`dueDate`/`reason`, `attractiveness`/`synergy`, `gates`, `remaining`, `activity`, `app`, `limit`, `label`, `code`, `days`, `recommendation`, `score`, `version`, `source`/`date`, `reason`, `company`, `track`, `stage`, `total`/`done` (§ `pages.json` freezes the exact key→placeholder map).
- **135 production call-site parameter bindings** updated across **20 production source files**: 129 bindings across 19 files by the codemod (including root-scoped `useTranslations()` full-key call sites in `deals/page.tsx`, `DealFunnel.tsx` via full-dotted-key literal resolution, the `pages.connectedApps` status-filter chip array `t(key, { count: n })` via `dynamicCallSites`, and multi-line `agingNote` bindings), plus 6 param-object bindings in `app/web-next/app/flows/flows-view-lib.ts` (`titleParams`/`noteParams` for `expiredTitle`, `expiringSoonTitle`, `costMeasuredNote`, `costUnknownNote`). **13 test expectation edits** across 3 test files (`dry-run-view.test.ts` 8, `connected-apps-page.test.ts` 3, `flows-console-view.test.ts` 2; codemod rewrote 6 and manual edits covered the 7 remaining `flows-view-lib` param-object assertions, `{p1}` substring pins, and one `tg("markers.detailsSummary", …)` snippet).
- No positional `{pN}` placeholders remain in any `pages.*` key in either catalog; the 4 percentile-name keys stay excluded/untouched, and unmigrated namespaces (`components.*`, `stages.*`, `s1Reference.*`, `market.*`, `common.*`) retain their positional placeholders verbatim.
- ICU plural/select structure preserved: `pages.flows.dryRunSession.ledgerLine` ko `LLM 호출 {calls, plural, other {#회}} · 런 {runs, plural, other {#회}}` / en `{calls, plural, one {# LLM call} other {# LLM calls}} · {runs, plural, one {# run} other {# runs}}`; `pages.flows.graph.markers.detailsSummary` ko `마커 해설 {count, plural, other {#건}}` / en `{count, plural, one {# marker note} other {# marker notes}}`.

### Migration tool

- `scripts/co-newbiz/migrate-positional-placeholders.ts` v1.1.0:
  - loads the frozen map JSON; validates namespaces and placeholder names;
  - rewrites both catalogs only for mapped keys, preserves 2-space JSON formatting, and proves structural reversibility (reversing the semantic names back to `pN` yields the byte-identical old value) plus placeholder count/kind parity;
  - rewrites production call sites through the TypeScript compiler API with scope-aware `useTranslations` / `getTranslations` binding resolution (multiple translator identifiers per file, multi-line object literals, shorthand, `as never` wrappers, explicit `dynamicCallSites` for non-literal key expressions, and v1.1.0 full dotted literal key resolution for root-scoped translators);
  - rewrites `tests/**` source-reading expectations: embedded `t("leaf", { pN: ... })` / `tg`/`tr`/`tp`/`tc`/`tk` snippets (short leaf or full dotted key) resolve by batch map, and catalog literal values resolve only against mapped keys the same test file references (exact or unique-substring match, uniform mapping required), preventing edits to unrelated synthetic fixtures; v1.1.0 adds translator-alias and full-key embedded resolution;
  - default is dry run; `--write` applies; `--check` verifies the migrated state (zero pending rewrites, no unresolved call sites, mapped keys carry the mapped placeholder names and migrated namespaces carry zero positional placeholders); fails loud on unresolved call sites or missing mappings.
- Map files `scripts/co-newbiz/placeholder-renames/admin-ops.json` and `pages.json` are retained; future batches add sibling files (`<batch>.json`) with the same schema. Registered in `scripts/SCRIPTS.md` (v1.1.0); VERSION_MANIFEST regenerated.

### Remaining batch G work (follow-up)

Totals at batch F: **681 keys / 908 occurrences per catalog** (532 keys p1-only, 106 p1+p2, 36 3+, plus the 4 excluded percentile-name keys). After G1 + G2:

| Namespace group | Keys | Occurrences/catalog | Status |
|---|---:|---:|---|
| `admin.*` | 88 | 109 | **done (G1)** |
| `pages.*` (flows 42/52, projects 25/29, connectedApps 20/21, deals 7/8, dealStage 5/7, brownfieldTargetDetail 5/5, opportunityDetail 5/6, dealOverview 2/3) | 111 | 131 | **done (G2)** |
| `components.*` (brownfieldTarget 29, capabilityJudgement 23, ourCompany 18, targetScope 10, segmentRemapDialog 9, entryMarketContext 8, gateDecision 6, entryMarketDerivationPanel 3, financialAnalysis 3, driverLinks 2, s5Linkage 2, capabilityAttainability 1) | 114 | 161 | remaining |
| `stages.s1`–`s5` (s1 52/73, s2 5/8, s3 32/44, s4 13/15, s5 41/47) | 143 | 187 | remaining |
| `stages.s6`–`s12` (s67 19/28, s8 92/148, s9 22/27, s10 14/19, s11 47/62, s12 16/19) | 210 | 303 | remaining |
| small namespaces (`s1Reference` 6/6, `market.sizing` 5/6, `common` 4/5) | 15 | 17 | remaining |
| **remaining total** | **482** | **668** | |

`payload.*` has 0 positional `pN` keys (its 4 keys use percentile names and stay excluded).

## Tests

- `tests/unit/i18n-positional-placeholders.test.ts` (7 tests): map coverage and expected key/occurrence counts in both catalogs (admin-ops 88/109, pages 111/131) with exact semantic placeholder names and no positional placeholders; migrated admin/ops and pages namespaces carry zero positional placeholders while the 4 percentile-name keys stay untouched; unmigrated namespaces keep positional placeholders with remaining counts (482 keys / 668 occurrences) and map files stay scoped; ICU plural structure preserved; admin and pages components/sources/tests carry no `{ pN: }` bindings; representative migrated admin and pages keys render in ko/en via `IntlMessageFormat` (`userCount`, `stoppedToast`, `dupItem`, `policySummary`, `errDomainInvalid`, `runNowLanded`, `createdValue`, `ledgerLine`, `detailsSummary`, `completionProgress`, `slotsRemaining`, `loadMore`).
- Updated source-reading/catalog expectations: `admin-connected-apps-panel.test.ts`, `admin-schedule-panel.test.ts`, `admin-source-domains-ui.test.ts`, `admin-watches-panel.test.ts`, `schedule-cron-picker.test.ts` (G1); `connected-apps-page.test.ts`, `dry-run-view.test.ts`, `flows-console-view.test.ts` (G2); plural representative tuple in `i18n-plural-quality.test.ts`.
- Existing parity guard (`i18n-parity.test.ts`) and flows resolution guard (`flows-i18n-resolution.test.ts`, which derives expected params from the updated emitters) pass unchanged; allowlist `scripts/co-newbiz/i18n-parity-allowlist.json` unchanged (2 Hangul endonyms, 7 identical values, empty `icuShape`).

## Verification

- `bun scripts/co-newbiz/migrate-positional-placeholders.ts --map scripts/co-newbiz/placeholder-renames/admin-ops.json --check` and `--map .../pages.json --check` — passed (catalogs + call sites fully migrated, 0 pending rewrites / 0 unresolved).
- `bun run lint:i18n` — PASS: i18n-lint 1472 files / 1035 Korean lines across 140 baseline files (0 violations, 0 shrink), dotted/dynamic 0, english-literals 1/1 baselined, locale-jargon 0, locale-union 1 finding / 1 baselined file, locale-format 0, prompt-literal 0 / empty allowlist.
- `bun run lint:prompts` — 0 findings / empty allowlist.
- `bun run typecheck:core`, `bun run typecheck:web`, `bun run typecheck:baseline` — verified (61 baselined errors, no new errors).
- `bun run design:lint` — no violations; `bun scripts/eval/inventory.ts` — LLM call-site inventory OK (45 files); generators/projections fresh; `bun scripts/audit.ts` — all checks passed (Biome profile gate clean over scripts with Biome 2.6.11).
- Full unit suite: **809 files / 10,712 tests passed** (0 failed), including `tests/unit/i18n-positional-placeholders.test.ts` (7 tests), the updated pages suites, and `flows-i18n-resolution.test.ts`/`i18n-parity.test.ts` (unchanged).
- No migration, no new ADR, no OpenAPI/API/schema change.
