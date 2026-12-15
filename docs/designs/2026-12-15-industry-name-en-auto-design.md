---
title: "Automatic English industry name (md_industry.name_en) and display-tag-free S1 queries"
status: approved
lang: en
date: 2026-12-15
last_updated: 2026-12-16
owner: backend-engineer (route, suggester, backfill, MCP), frontend-engineer (editor field), platform-lead (contract review)
domain: technical/app
related: docs/adr/0229-industry-name-en-auto-suggestion.md, docs/adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md, docs/adr/0154-mcp-remote-transport-oauth-and-proposal-only-decisions.md, docs/adr/0012-audit-log-append-only.md, app/web-next/lib/industry-name-en.ts, app/web-next/lib/industry-name-en-suggest.ts, app/web-next/lib/s1-query-expansion.ts, app/web-next/app/api/market-overview/industry/[industryId]/route.ts, app/web-next/app/api/market-overview/analyses/route.ts, app/web-next/components/stages/market/IndustryTable.tsx, app/web-next/components/stages/market/useMarketList.ts, app/web-next/prompts/prompts.json, mcp/co-newbiz/tools/stage-tools.ts, scripts/co-newbiz/backfill-industry-name-en.ts, tests/unit/industry-name-en.test.ts, tests/unit/industry-name-en-ui.test.ts, tests/unit/industry-name-en-backfill.test.ts, tests/unit/s1-query-expansion.test.ts, tests/unit/mcp-stage-tools.test.ts, docs/architecture/api-spec.md, docs/architecture/openapi.yaml
spec: 2026-12-15-industry-name-en-auto
---

# Automatic English industry name and display-tag-free S1 queries

- **Status**: approved for implementation by the dispatching PM brief; **implemented in the working tree (2026-12-16), pending PM approval of ADR-0229 and merge**. ADR: `docs/adr/0229-industry-name-en-auto-suggestion.md`.
- **Scope**: the existing industry create route (`POST /api/market-overview/analyses`) and update route (`PATCH /api/market-overview/industry/{industryId}`), one new prompt-registry key, one pure helper module and one suggester module, the S1 query builder, the inline industry editor, the `update_market_industry` MCP tool, one backfill script and their tests/docs. **No new route, no new table, no migration.**

## 1. Problem

`md_industry.name_en` was never a real English name:

1. **Creation copies the Korean name.** `POST /api/market-overview/analyses` inserted `name_ko` into `name_en` (the column is `NOT NULL`).
2. **Nothing can change it.** The PATCH route updated only `name_ko`, `ksic_code` and `pinned`, and no UI edits `name_en`.
3. **S1 English search degrades.** `chooseIndustryTerm` (`lib/s1-query-expansion.ts`) prefers a Latin `name_en` for English queries and skips a Hangul one, falling back to `name_ko` — so an analyst who renamed an industry to the Korean name for "OT security" got mixed-language queries (the Korean name followed by `market size 2026`).
4. **Display tags leak into queries.** A tag such as the Korean demo tag in square brackets, when part of a stored name, reached the query text (a stored `name_en` carrying that tag in front of a Korean power-plant OT security name was found in a copy of the live database).

## 2. Decisions

| # | Decision |
|---|---|
| D-1 | **English name suggestion.** A small suggester asks the existing LLM entry point (`completeOrFallback`, prompt key `s1.industry_name_translate`, agent `market-intelligence-agent`, activity `S1.market-research`, run-ledgered in `llm_call_log`) to translate a Korean industry name into a concise standard English market term (for example the Korean name for "OT security" → `Operational technology (OT) security`). Display tags are stripped from the input first. |
| D-2 | **Validated output, deterministic fallback.** The model output is accepted only if it is Latin-only, 1–120 characters, free of quotes/newlines/control characters and Hangul/CJK, and contains a letter; edge quotes, a trailing period and display tags are removed. Any failure — no LLM configured, provider error, an 8-second timeout, unparseable or invalid output — resolves to "unavailable": the caller keeps the current value (creation keeps `name_ko` because the column is `NOT NULL`; PATCH leaves `name_en` untouched). A Latin-only name (for example `OT`) passes through without an LLM call. |
| D-3 | **No provenance column — a rule instead.** A Korean rename re-suggests `name_en` only when the stored value is **not human-set**, defined as one of: empty/null; equal to the previous `name_ko` (what creation used to write); containing Hangul (never a valid English name); equal to the value the auto-suggester last wrote (read from `audit_log`, see §5). |
| D-4 | **PATCH accepts `name_en`.** A string (trimmed, 1–120 chars, no Hangul/CJK, no control characters) is stored as given and **always wins**; `null` requests an automatic suggestion; anything else answers `400 invalid_name_en`. A body carrying only `name_en` is a valid request. |
| D-5 | **Creation accepts an optional `name_en`** with the same validation; omitted/null on a new industry → suggested, `name_ko` as the fallback. Reusing an existing same-name industry changes nothing. |
| D-6 | **Audit.** An automatic (LLM) write appends `md_industry.name_en_llm_fill`; an explicit write appends `md_industry.name_en_set`; both with target `industry:<id> name_en=<value>`, actor = the calling user (agents inherit the user's session — FR-SEC-08). The generic MCP tool-call audit is unchanged. |
| D-7 | **S1 queries never contain display tags.** The query builder strips bracketed tags (the Korean demo tag in square brackets, `[demo]`, full-width `【…】`/`［…］`) and parenthesized tags only when the whole parenthetical is a known tag word (the Korean words for demo, test, sample, example, temporary and virtual, plus `demo`, `test`, `sample`, `example`, `dummy`, `mock`, `draft`, `temp`) from the industry term, its aliases and the LLM-expansion prompt, in both Korean and English queries. A real qualifier such as the parenthesized acronym `(ESS)` after a Korean energy-storage name is kept. |
| D-8 | **One backfill script**, dry-run by default (§9). |

## 3. API contract (implemented)

`PATCH /api/market-overview/industry/{industryId}` — the non-empty subset of `name_ko`, **`name_en`**, `ksic_code`, `pinned` (ADR-0226 semantics are unchanged for the other three).

| `name_en` in the body | Result |
|---|---|
| a valid string | stored trimmed; wins over any accompanying rename; `meta.name_en_source = "explicit"` |
| `null` | suggestion requested from the (possibly renamed) Korean name; stored if available (`llm` or `latin_passthrough`), else unchanged (`unchanged`) |
| omitted, `name_ko` unchanged | `name_en` untouched, no LLM call |
| omitted, `name_ko` changed, stored value auto-managed (D-3) | re-suggested; unavailable → untouched |
| omitted, `name_ko` changed, stored value human-set | preserved |
| `""`, whitespace, over 120 chars, Hangul/CJK, control characters, non-string | `400 invalid_name_en` |

The 200 response keeps `{id, name_ko, name_en, ksic_code, naics_code, pinned}` and adds `meta.name_en_source` (`explicit` / `llm` / `latin_passthrough` / `unchanged`). Permissions are unchanged (`analyst`+, admin refused with `403 role_forbidden`, viewer `403 role_required`).

`POST /api/market-overview/analyses` additionally accepts the optional `name_en` (D-5).

## 4. Suggester and prompt

- `lib/industry-name-en.ts` — pure (no IO/DB/LLM imports, so the query builder may import it): `stripDisplayTags`, `validateExplicitNameEn`, `sanitizeSuggestedNameEn`, `isAutoManagedNameEn`, `hasHangul`. Hangul in code is written as `\uXXXX` escapes so the i18n baseline does not grow.
- `lib/industry-name-en-suggest.ts` — `suggestIndustryNameEn(nameKo, translator?)`, the LLM-backed default translator, a test seam (`setIndustryNameEnTranslator`), `lastAutoNameEn(db, industryId)` and the audit helpers. Tests never touch the network: every route test injects a stub translator.
- `prompts/prompts.json` key `s1.industry_name_translate` (five-section skeleton, JSON output `{"name_en": "..."}`); `prompts.generated.ts` and `pm-catalog.generated.ts` are regenerated by their generators. The prompt treats the industry name as data, not instructions.

## 5. Why a rule and not a provenance column (D-3)

A `name_en_source` column would need a migration, an ADR and a backfill for a signal that already exists:

- **Legacy rows** carry `name_en = name_ko` (creation) — equal-to-old-`name_ko` or Hangul-bearing identifies them exactly; a Hangul English name is never human intent.
- **Auto-suggested rows** are identified by `audit_log`: `lastAutoNameEn` returns the value of the most recent `md_industry.name_en_llm_fill` for the industry **only if no later `md_industry.name_en_set` exists**, so a person's later edit stops the auto-follow. Without this clause an LLM-suggested value would look human-set on the next rename and the analyst's scenario ("rename again → the English name follows") would silently break after the first suggestion.
- **Residual risk (accepted):** a person who types a value identical to the last automatic suggestion is indistinguishable from it and will still be auto-followed; the value is identical, so nothing is lost until the next rename, and the editor shows the current value so the person can change it. If the audit rows are ever pruned (they are append-only, ADR-0012) the rule degrades to "preserved", never to "overwritten".

## 6. S1 query builder (D-7)

`chooseIndustryTerm`, `selectAliases` and `buildExpansionPrompt` clean every candidate (name, English name, aliases) through `stripDisplayTags`. A candidate that is empty after cleaning is skipped; the English path still skips Hangul candidates and falls back to the cleaned Korean name only when no Latin candidate exists. Tests: tagged names produce no bracket/parenthesized tag in any Korean or English query, a Hangul-only `name_en` falls back to the cleaned Korean name, and a real qualifier survives.

## 7. UI — inline industry editor

The inline editor in the S1 industry table (`IndustryTable.tsx`, opened by the row's edit action) gains an **English name** field under the Korean-name input:

- shows the current `name_en`; editable; `maxLength` 120; `lang="en"`; placeholder "e.g. Operational technology (OT) security";
- helper text (shared `aria-describedby` target): "Suggested automatically when the Korean name changes. Edit it to set your own; clear it to get a new suggestion.";
- save sends `name_en` **only when the person changed it** (`buildIndustryEditPatch`): untouched → omitted (server may auto-follow a rename); typed → the typed value; cleared → `null` (fresh suggestion). Hangul in the field is rejected client-side with a message before the request (the server still enforces `400 invalid_name_en`);
- i18n: `stages.s1.industryTable.englishName{Label,Hint,Placeholder}` and `stages.s1.useMarketList.theEnglishNameMustUseLatinLetters` in `ko.json` and `en.json`; no raw Korean literal enters `.ts/.tsx`.

### Accessibility

- The field is wrapped in a `<label>` whose visible text is "English name" (the Korean catalog carries the Korean equivalent), so the accessible name is programmatic, not placeholder-only; the Korean-name input keeps its existing `aria-label`.
- The helper text has a stable id (`industry-name-en-hint-<industryId>`) referenced by `aria-describedby`, so screen readers announce the guidance with the field.
- Keyboard: the new input follows the Korean-name input in DOM order (name → English name → KSIC → Save → Cancel), no focus trap, Save/Cancel unchanged; focus still starts on the Korean-name input.
- No colour-only state: the field has no error colour of its own — validation failures use the existing page-level error message path (`setError`), and the text uses the `--muted-fg` token at the `--fs-caption` size already used elsewhere in the market stage (no hard-coded colours; `bun run design:lint` is part of the verification list).
- `lang="en"` lets assistive technology switch pronunciation for the English value inside the Korean UI.

### Preview

- **Verified (automated):** `tests/unit/industry-name-en-ui.test.ts` renders `IndustryTable` with an open editor in the Korean and English catalogs and asserts the label, current value, `lang`, `maxLength`, `aria-describedby`/hint id wiring, absence of the field when no editor is open, ko/en key parity, and the exact PATCH bodies.
- **Not yet verified:** a live-browser preview of the editor (layout of the stacked fields inside the name cell at narrow widths, focus order, the saving state). The agent that implemented this change did not run the dev server; the PM or a reviewer should open S1 → industry list → edit on a row, at desktop and mobile widths, before merge. The stacked layout reuses `sizing-new-input` and the market-stage caption token, so no new CSS was added.

## 8. MCP and documentation

`update_market_industry` (`mcp/co-newbiz/tools/stage-tools.ts`): body hint and description now state `name_en` (explicit string wins; `null` asks for a suggestion; Korean rename re-suggests only when the stored value was never human-set; `400 invalid_name_en`). Updated with the tool: `docs/manuals/mcp-user-guide.md` and `_ko.md`, `docs/architecture/{api-spec.md,openapi.yaml,srs.md (FR-IND-04),mcp-integration.md}` and the generated library projection. The tool stays in the shared registry, REST-only (ADR-0011); there is no new scope and no new route.

## 9. Backfill script

`scripts/co-newbiz/backfill-industry-name-en.ts` (modelled on `backfill-external-cagr-null.ts`):

- **Candidates**: `md_industry` rows whose `name_en` contains Hangul. A Hangul-free `name_en` is human-set and is never read or modified.
- **Default dry-run** only lists candidates (no LLM call). `--suggest` additionally previews the suggestion for each row (LLM, no writes).
- **`--apply`** requires explicit `--db-path` and `--backup-dir`; takes a backup, writes a rollback manifest of every prior value, updates only validated suggestions in one transaction guarded by the prior value (a concurrent edit is never overwritten), appends `md_industry.name_en_llm_fill` provenance per LLM-set value and one summary `md_industry.name_en_backfill`. Idempotent; `--rollback <manifest>` restores the recorded values only where the row still holds what the script wrote.
- **Run status:** exercised on a temp copy of the live database (taken with `VACUUM INTO`) in dry-run `--suggest` mode only: 22 of 22 industries were candidates, and all 22 received a valid suggestion. It has **not** been run with `--apply` anywhere but test databases and **must not** be run on `db/data/co-newbiz.sqlite` without a DBA-run backup and PM approval.

## 10. Non-goals

- No schema change, no `name_en_source` column, no migration; `name_en` stays `NOT NULL`.
- No automatic re-translation of `name_en` when `name_ko` is unchanged, and no scheduled re-suggestion.
- No change to how S1 uses `name_en` beyond the tag stripping (the query-language choice stays in `s1-search-locale`).
- The suggestion is a display/search term, not evidence, and never a decision; a person can overwrite it at any time (decision-support boundary).

## 11. Verification

`bun test` of `industry-name-en`, `industry-name-en-ui`, `industry-name-en-backfill`, `s1-query-expansion`, `mcp-stage-tools`, `market-overview-ksic`, `linked-analysis-chaining`, the prompt-registry/pm-catalog/prompt-placement/flows-api/s1-llm-call-attribution pins and `i18n-lint`; `bun run typecheck:web` and `typecheck:core`; `bun run design:lint`; `biome ci` on the changed files; `bun scripts/co-newbiz/audit-variant.ts`.

## 12. Documentation of record

ADR-0229; `docs/architecture/{api-spec.md,openapi.yaml,srs.md,mcp-integration.md}`; `docs/manuals/mcp-user-guide{,_ko}.md`; `scripts/SCRIPTS.md`; `CHANGELOG.md`.
