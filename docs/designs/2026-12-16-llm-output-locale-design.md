---
title: "Locale-extensible analysis outputs: English-only prompt registry, request output locale, per-locale stored content, and code-based deterministic text"
status: approved
lang: en
date: 2026-12-16
last_updated: 2026-12-16
owner: platform-lead (design and seam review); implementers under PM dispatch — backend-engineer (LLM client, routes, jobs, MCP), data-architect (schema), dba (migration and backfill execution), frontend-engineer (S1 read path, badge, switcher), i18n-specialist (locale registry, catalogs, translation prompt), security-engineer (prompt-injection and translation-validation review), release-engineer (migration ordering)
domain: technical/app
related: docs/adr/0230-llm-output-locale.md, docs/adr/0184-ui-i18n-catalog-adoption.md, docs/adr/0108-single-documentation-surface.md, docs/adr/0005-run-based-versioning-and-attribution.md, docs/adr/0014-deployment-and-rollback-discipline.md, docs/adr/0012-audit-log-is-append-only.md, docs/adr/0128-runtime-pm-agent-orchestration.md, docs/adr/0155-llm-usage-cost-and-structured-output.md, docs/adr/0183-runtime-pm-gateway-catalog-and-flow-console.md, docs/adr/0228-s1-external-cagr-null-and-precision.md, docs/designs/2026-10-23-i18n-ui-adoption-design.md, docs/designs/2026-10-25-agent-assignment-prompt-standard-design.md, app/web-next/prompts/prompts.json, app/web-next/lib/llm.ts, app/web-next/lib/prompts.ts, app/web-next/lib/llm-json.ts, app/web-next/lib/dry-run.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/i18n/config.ts, app/web-next/i18n/request.ts, scripts/co-newbiz/generate-prompt-registry.ts, scripts/co-newbiz/i18n-lint.ts, tests/eval/call-sites.yaml
spec: 2026-12-16-llm-output-locale
---

# Locale-extensible analysis outputs

- **Status**: approved (2026-12-16; ADR-0230 **Accepted** 2026-12-16 and the owner decided Q1–Q8 as recorded in §14). Design only: no application code, no migration and no database change is made by this document.
- **Amendment note (2026-12-19)**: the S1-first waves scope and the Q8 document-body deferral are extended/superseded by `docs/designs/2026-12-19-multilingual-coverage-design.md` / ADR-0236 (with the localization worker drain in ADR-0237): all S1–S12 stages plus wiki, glossary and manuals are covered, and documents become multilingual. The architecture delivered here (locale registry, `localized_content` side table, code+params deterministic text, async `localize_artifact` job, badges) is retained; the §12 waves are superseded by the multilingual design's §14 PR plan.
- **Trigger** (user requirement, 2026-12-16, plus three binding follow-ups the same day):
  1. All LLM prompts are written in English.
  2. Analysis results (the user's word: "deliverables") follow the languages the system supports — today Korean and English — and **the set of languages will grow**.
  3. **No prompt text lives in code.** Every instruction, template, few-shot example and schema description lives in the prompt registry, in English; code references it by key and passes data only.
  4. **Results are stored per supported language** in the database; adding a language must need no code change.
  5. Acceptance symptom: with the UI switched to English, analysis results still appear in Korean. Both sources must be fixed — (A) LLM narrative and (B) deterministic Korean prose that code writes into stored payloads.
  6. **Every prompt the system uses must be visible in the Flow Console.** The registry is the single source for the console, and a prompt that has no console entry counts as a violation.
- **Surfaces touched (eventually)**: DB (new tables and columns), API (locale resolution, localized read overlay, preferences, MCP pass-through), LLM layer (registry v3, render API, lint), jobs (enqueue-time locale capture, localization job), UI (S1 read path, fallback badge, switcher), ops (backfill scripts, coverage check). This document is the seam contract; §12 orders the work.

---

## 1. Current state (evidence)

### 1.1 Prompts

| Fact | Evidence |
|---|---|
| The registry has 50 prompts; every one has a `# Language` section. 45 pin Korean ("Respond in Korean regardless of the instruction language…"); the 5 `committee.*` prompts follow the topic language; `s1.industry_name_translate` pins English for `name_en`; `s1.search_query_expand` follows the requested query language. | `app/web-next/prompts/prompts.json` (counted 2026-12-16) |
| 21 of 50 prompts contain Hangul, all inside `# Language` (the Korean marker words) or `# Output contract` examples (`s9.dd_tailor` shows Korean example values for `item_label` and `rationale`). | same |
| The generator's machine bar allows Hangul only inside `# Language` and `# Output contract`; its header comment states "Korean response pinned". | `scripts/co-newbiz/generate-prompt-registry.ts:39`, `:143`, `:248-256`; `prompts.json` `$comment` |
| The Korean output pin is a recorded decision. | `docs/designs/2026-10-25-agent-assignment-prompt-standard-design.md` D3 (line 69) and §5.2 item 2 (line 213); i18n design §4 last bullet ("stage payloads, reports … stay Korean") |
| A registry entry holds only a `system` text. Call sites build the **user** message in code, and most of the instruction prose lives there: e.g. `askJson` prepends a Korean "Industry:" label and appends a per-call Korean instruction (`lib/market-sizing-pipeline.ts:846`), 19 `askJson`/`askJsonTracked` call sites in that file alone, the R2 excerpt-extraction instruction (`:2112-2127`), the value-chain position instruction (`:3227`), the KSIC instruction (`:929`). | as cited |
| Inline system prompts outside the registry: `lib/agent-chains.ts:53` (Korean, with a role assignment the registry bans), `app/api/agents/query/route.ts:105-130`, `lib/review/ai-second.ts:125-135` (English). | as cited |
| Inline instruction text inside the LLM client itself: structured-output instruction (`lib/llm.ts:431`), repair follow-up (`lib/llm.ts:474`), JSON retry reminder starting with the Korean RETRY-REQUEST tag (`lib/llm-json.ts:219-220`), dry-run sample input and fallback text (`lib/dry-run.ts:412-414`). | as cited |
| No output-locale parameter exists anywhere in the LLM layer (`lib/llm.ts`, `lib/prompts.ts`). `promptAgent()` returns run-ledger metadata only. | `lib/prompts.ts:9-43`; `lib/llm.ts:289-352`, `:410-482`, `:1049-1099` |
| One precedent: AI-2nd review already accepts an advisory BCP-47 `locale` and appends an inline English sentence to its system prompt. | `lib/review/ai-second.ts:111-112`, `:160-164` |
| Flow Console dry-run replaces only the **system** message (`promptOverride`) and only for prompts with a static agent; prompts whose agent is chosen at runtime are refused as `dynamic_prompt`. Dynamic user-message instructions are therefore invisible to the console. | `lib/llm.ts:921-928`, `:1063-1065`; `lib/dry-run.ts:69-80`, `:389-451` |
| `pm.flow_suggest` answers in Korean, and its `improvedSystem` becomes a proposed repository prompt — Korean can re-enter the registry through the console. | `prompts.json` key `pm.flow_suggest`; `lib/dry-run.ts:712-794` |

### 1.2 Locale plumbing

| Fact | Evidence |
|---|---|
| Supported locales are a TS constant: `locales = ["ko","en"]`, `defaultLocale = masterLocale = "ko"`, cookie `NEXT_LOCALE`. | `app/web-next/i18n/config.ts:13-22` |
| Locale negotiation runs only inside next-intl `getRequestConfig`: cookie → `Accept-Language` → default. No API route reads it. | `app/web-next/i18n/request.ts:52-58`; grep of `app/api` for `locale` finds only search-locale diagnostics (`app/api/market-overview/analyses/[id]/route.ts:249-254`) |
| The switcher writes only the cookie; there is no stored per-user preference. | `components/LocaleSwitcher.tsx:78`; `app_user` columns (`db/migrations/0008_accounts_and_pii.sql:12-33`; only `email` added later, `0185_notification_delivery.sql:74`) |
| MCP calls the REST API with `Content-Type` and `Authorization` only — no cookie, no `Accept-Language`. Every MCP-triggered run therefore resolves to `ko` today. | `mcp/co-newbiz/shared/rest-client.ts:56` |
| S1 runs detached from the request (`void runSizingPipeline(db, id)`), and queued dependents start later under the system actor `market-sizing-queue`. | `app/api/market-overview/analyses/[id]/rerun/route.ts:164`, `:181`, `:376` |
| Generic background jobs carry a free-form `payload_json`. | `db/migrations/0117_execution_job.sql:14-31`; `lib/execution-jobs.ts:63-91` |
| "Search locale" (market geography → Serper `gl`/`hl`, query template language) is a different concept from the user's output locale and must stay separate. | `lib/s1-search-locale.ts:21-31`; `lib/market-sizing-pipeline.ts:2792-2807` |

### 1.3 Stored outputs and deterministic Korean

| Fact | Evidence |
|---|---|
| `market_sizing_version` is immutable and versioned (`payload`, `changelog`, `confidence_basis`, invalidation columns). | ADR-0005; `db/migrations/0180_data_confidence_unknown_grade.sql:12`, `0220_s1_data_source_required.sql:71-73` |
| S1 writes deterministic Korean prose into the payload: consensus tolerance texts (`market-sizing-pipeline.ts:1031-1033`, `:1135`), source notes (`:4620`, `:6000`, `:6528-6552`), `externalNote` (`:5704-5815`, `:6019`), degeneracy notes (`:5609-5610`), step-summary fallback text (`:899`), `pendingInputs` (`:6281`, `:6327`), changelog (`:6839`). | as cited |
| Precedent for code-plus-catalog: ADR-0228 persisted `toleranceKind` and renders the caveat from the catalog, while versions stored earlier render their stored note unchanged. | `lib/market-sizing-pipeline.ts:1042`; `components/stages/market/SizingGrowthTabs.tsx:212-216`; `GrowthBannerViews.tsx:93` |
| Korean enum values are stored as codes in one place: `market_sizing_analysis.linked_relation` (CHECK over four Korean value-chain relation words: downstream, second-tier downstream, upstream, second-tier upstream). | `db/migrations/0094_market_sizing_analysis_queue.sql:58` |
| Size of the Korean-literal debt: the i18n baseline records **4,947 Korean code lines in 283 files** — `lib` 3,951 lines / 163 files, `app/api` 589 / 84, `components` 396 / 29. Largest: `market-sizing-pipeline.ts` 286, `country-taxonomy.ts` 250 (data), `gate-brief.ts` 137, `process-flow.ts` 126, `company-profile-pipeline.ts` 114, `business-case-generator.ts` 110. 58 files call the LLM. | `scripts/co-newbiz/i18n-lint.baseline.json` (summed 2026-12-16) |

### 1.4 Korean marker strings

This document names the four Korean marker strings by their English meaning, to keep the document English-only: **NEEDS-VERIFICATION**, **ESTIMATE-NEEDS-VERIFICATION**, **INSUFFICIENT-EVIDENCE** and the **RETRY-REQUEST** tag. Their exact Korean literals are in the cited files.


| Marker | Where it enters | Code that **reads** it |
|---|---|---|
| NEEDS-VERIFICATION | 17 prompts tell the model to emit it; server fallbacks write it (`app/api/opportunities/[id]/sketch/route.ts:170-182`, `app/api/projects/[id]/deal-structure-recommendation/route.ts:53-54`, `lib/company-profile-pipeline.ts:706-707`, `lib/market-sizing-pipeline.ts:5609-5610`); catalog-like constant `KO_DATA.needsVerification` (`lib/ko-data-values.ts:15`); rule file `lib/universe-direction-rules.json:3` | `lib/universe-direction.ts:240` (`text.includes(UNVERIFIED_MARKER)`); `components/stages/DealStructureStage.tsx:300-312` (equality with `KO_DATA.needsVerification`) |
| ESTIMATE-NEEDS-VERIFICATION | 2 prompts (`s2.entry_market_draft`, `s8.ev_band_recommend`) | none found — display only |
| INSUFFICIENT-EVIDENCE | 1 prompt (`s11.integrated_insight`); fallback texts (`lib/agent-chains.ts:55`, `:127`); verdict label maps for the `insufficient` enum (`lib/brownfield-precheck.ts:16`, screening-draft route `:46`); server summaries (`lib/capability-judgement-draft.ts:214`, `:486`; `lib/capability-holding-check.ts:285`) | none parse it from LLM output — the enum `insufficient` is already the code (`lib/brownfield-precheck.ts:8`) |
| RETRY-REQUEST | prompt-side retry reminder `STRICT_JSON_REMINDER` (`lib/llm-json.ts:219-220`) — not an output marker | `tests/unit/llm-json-batching.test.ts:138-139` |

Golden eval cases contain no Hangul (`tests/eval/golden/cases/*.yaml`, 0 of 14 files) — their expectations are structured and locale-neutral.

---

## 2. Principles (binding)

- **P1 — Prompts live only in the registry, in English.** No instruction, template, few-shot example, field description or schema prose appears in code. Code passes **data** and **flags** to a registry key. Enforced by a generator bar and a lint (§5).
- **P2 — One locale registry.** A single JSON file lists the supported locales, their fallback chains and their LLM language names. next-intl config, request negotiation, the LLM output directive, DB validation, the switcher and the tests all read it. Adding a language is one registry entry plus catalog files (§3).
- **P3 — Narrative is stored per locale; deterministic text is stored as codes.** LLM narrative is persisted per supported locale in a side table keyed to the immutable artifact (§7). Code-generated text is persisted as `code + params` and rendered from catalogs at read time, so a new language needs only catalog files (§8).
- **P4 — The requester's locale is the source locale.** It is captured when work is requested or enqueued, persisted on the run, and used for generation. Other locales are filled by an asynchronous localization job (§9).
- **P5 — Machine contracts never localize.** JSON keys, enum and vocabulary values, codes, ids, marker tokens, units, numbers, URLs, citation tags (`[U1]`, `[N]`) and verbatim evidence quotes stay as specified in every locale (§6.3).
- **P6 — Every prompt is visible in the Flow Console.** The registry is the single source for the console (blueprint, prompt viewer, run ledger, dry-run), so a prompt that is not in the registry, or that has no console entry (a stage, an activity, or an explicit cross-stage/platform group), counts as a violation. A new prompt is not done until it appears in the console (§10).

---

## 3. Locale registry (SSOT)

### 3.1 File and shape

`app/web-next/i18n/locales.json` (inside the Next.js app root so both the server bundle and the client switcher can import it; scripts import it by path).

```json
{
  "$comment": "Locale registry SSOT (ADR-0230). Adding a locale = one entry here + locales/<code>.json. No code change.",
  "defaultLocale": "ko",
  "masterLocale": "ko",
  "locales": [
    { "code": "ko", "status": "active", "intlTag": "ko-KR", "direction": "ltr",
      "endonym": "<Korean endonym>", "englishName": "Korean", "llmLanguageName": "Korean",
      "fallback": [], "eagerLocalization": true },
    { "code": "en", "status": "active", "intlTag": "en-US", "direction": "ltr",
      "endonym": "English", "englishName": "English", "llmLanguageName": "English",
      "fallback": ["ko"], "eagerLocalization": true }
  ]
}
```

- `status`: `active` (offered in the switcher, eagerly localized), `preview` (resolvable and testable, hidden from the switcher, not eagerly localized), `retired` (no longer offered; stored rows stay readable).
- `fallback`: ordered chain tried after the requested locale. The artifact's source locale is always the last resort, so a read never fails.
- `eagerLocalization`: whether new artifacts are translated into this locale immediately (§9). For rarely used future locales set `false`; content is then produced on request.

### 3.2 Consumers

| Consumer | Change |
|---|---|
| `i18n/config.ts` | `locales`, `defaultLocale`, `masterLocale`, `localeDirection`, `intlTag` derive from the JSON. `Locale` becomes a validated string type (`isLocale`), not a closed `"ko" \| "en"` union. |
| `i18n/request.ts` | The negotiation body moves into a pure `negotiateLocale({ explicit, cookie, profile, acceptLanguage })` in `i18n/negotiate.ts`; next-intl and route handlers both call it. |
| `components/LocaleSwitcher.tsx` | Lists `active` entries by endonym (already registry-ordered). |
| LLM directive | `llmLanguageName` fills the `_shared.language_directive` fragment (§6.2). |
| DB | `md_locale` master table mirrored from the registry by an idempotent sync (§7.4). |
| Tests | Catalog parity iterates the registry instead of hard-coding `en`; one test injects a third locale (§11.4). |

Search languages (`lib/s1-search-locale.ts`, `lib/s1-query-expansion.ts`, `lib/s1-reference-resolver.ts`) and glossary term languages (`lib/glossary-form.ts`) are **not** UI locales and keep their own type (`SearchLanguage`); a lint rule forbids new `"ko" | "en"` unions outside those allowlisted modules (§11.4).

---

## 4. Output locale resolution

### 4.1 Interactive requests (route handlers)

`resolveRequestLocale(req, ctx)` returns the first supported value of:

1. an explicit `locale` in the body or query (MCP tools and API clients may pass it);
2. the `NEXT_LOCALE` cookie (browser);
3. `app_user.preferred_locale` (new nullable column; written by `PUT /api/me/preferences` when the switcher changes language, so non-browser callers inherit the user's choice);
4. `Accept-Language`;
5. `defaultLocale`.

MCP: both the shared REST client (stdio) and the in-process HTTP/OAuth port forward an optional `locale` tool argument as the explicit `locale` query parameter (step 1; the `Accept-Language` header is kept for compatibility), so an explicit MCP locale outranks the stored profile without changing browser negotiation priority (no new tool, no new route; ADR-0011/0154 unchanged). Without it, the token's user profile (step 3) decides, so a user who works in Korean gets Korean from MCP-triggered runs and an explicit `locale: en` stores English.

### 4.2 Background and detached work

The locale is captured **at request or enqueue time** and persisted; workers never guess.

| Path | Capture | Persisted as |
|---|---|---|
| S1 analysis create / rerun / queued dependent | requester's resolved locale at the moment the row is created or rerun | `market_sizing_analysis.output_locale` (new column; updated on rerun because it is request state, not a version) |
| `execution_job` (calibration cycle, sizing propagation, localization) | submitter's locale | `payload_json.outputLocale` (no schema change) |
| Committee session | convener's locale at session creation | `process_run.meta_json.outputLocale` (no schema change) |
| Scheduled / catch-up runs with no requester | the refreshed artifact's previous source locale; else `defaultLocale` | same column or payload field as above |
| Dry-run sessions | chosen in the console (default: viewer's locale) | `dry_run_session` field (§10) |

### 4.3 Locale policy per prompt

Each registry entry declares `localePolicy`:

| Policy | Meaning | Keys |
|---|---|---|
| `request` (default) | Narrative in the resolved output locale. | most prompts |
| `fixed:<code>` | Output language is part of the contract. | `s1.industry_name_translate` → `fixed:en` |
| `search_market` | Output follows the search market language, not the user. | `s1.search_query_expand` |
| `none` | No narrative output; directive omitted. | `pm.query_classify`, `s1.ksic_classify` |

Committee prompts become `request` with the session locale (the convener's locale; decided 2026-12-16, Q4). This retires the "follow the topic language" exception.

---

## 5. Prompt registry v3 (P1)

### 5.1 Entry kinds

`prompts.json` keeps one array; each entry gains `kind`:

| Kind | Content | Catalog / dry-run |
|---|---|---|
| `prompt` (existing) | `system` (5-section skeleton) + optional `userTemplate` | catalog activity + agent; dry-runnable |
| `user_template` | `parent` (a `prompt` key) + `template` | inherits agent, activity and purpose from the parent; recorded in `detail.template`; dry-runnable as a variant of the parent |
| `fragment` | reusable English text block | no agent; included by other entries; dry-run covers it through its includers |

Example: the 19 S1 `askJson` instructions become `user_template` entries under `s1.sizing_ask_json` (`s1.sizing_ask_json.value_chain_position`, `.base_allocation`, `.anchor_extra`, …). The R2 extraction protocol becomes the `userTemplate` of `s1.search_excerpt_extract` with two fragments (`…full_text`, `…snippet`). The generic pieces become fragments: `_shared.language_directive`, `_shared.json_retry_reminder` (was the Korean RETRY-REQUEST reminder), `_shared.structured_json_instruction` and `_shared.structured_repair` (were `lib/llm.ts:431`, `:474`), `_shared.untrusted_source_notice`, `pm.dry_run_sample_input`.

### 5.2 Composition rules for dynamic parts

A deliberately tiny template language:

- `{{name}}` — **data** interpolation only. The value is inserted as data, never as instruction. Long or multi-line values are wrapped by the renderer in a fenced data block (`<data name="excerpts">…</data>`), which is what the `# Evidence boundary` sections already tell the model to treat as non-instructions.
- `{{> fragment.key}}` — include a registry fragment.
- `{{#flag}}…{{/flag}}` — conditional section on a **boolean** param. Conditional prose lives in the registry, not in a code ternary.
- No loops, no expressions, no helpers. Lists are pre-formatted by code as data (e.g. numbered excerpts `[0] title (url)` + text); data formatting may not contain instruction prose, and data labels are English (`Industry:` replaces the Korean label).
- Every placeholder a template uses must be declared in the entry's `params`; the generator fails on an undeclared or unused param, an unknown fragment, a cycle, or a non-boolean conditional.

### 5.3 Render API

```ts
renderPrompt(key: PromptKey | TemplateKey, opts: {
  params?: Record<string, string | number | boolean>;
  outputLocale: Locale;          // required; validated against the registry
}): { messages: LlmMessage[]; agent: AgentCallMeta; templateHash: string }
```

- Builds the system text (with the language directive filled for the entry's `localePolicy`), renders the user template, and returns run-ledger metadata from `promptAgent()` with `detail.outputLocale` and `detail.template` added (both are allowed metadata under the `detail_json` sanitizer, `lib/llm.ts:814-828`).
- `templateHash` hashes the **registry source** (system + template + included fragments), not the rendered text, so ADR-0155 per-prompt cost attribution stays stable across locales.
- `systemMessage()` / `promptSystem()` remain as thin wrappers during migration and are removed when the lint baseline reaches zero.
- The LLM entry points (`complete`, `completeDetailed`, `completeStructured`, `completeOrFallback`, `stream`) do not change signature; they record `agent.detail.outputLocale` when present. The structured-output instruction and repair text they add today come from the registry fragments.

### 5.4 Generator machine bar v3

Additions to `scripts/co-newbiz/generate-prompt-registry.ts`:

1. **No Hangul anywhere** in `system`, `userTemplate`, `template` or fragment text. During migration a transitional allowlist `{key, reason, expires}` lets an existing entry keep Hangul until its migration PR; an expired entry fails the generator. The `# Language` section content is replaced by `{{> _shared.language_directive}}` plus optional English extras (e.g. "Industry names stay in noun form.").
2. Template validation (§5.2).
3. `kind`/`parent`/`localePolicy` validation; `user_template` parents must be `prompt` entries.
4. Unchanged: 5-section skeleton, closed heading vocabulary, ONE-JSON clause, Explanation-style clause.

### 5.5 Prompt-literal lint (enforcement of P1)

New `scripts/co-newbiz/prompt-literal-lint.ts`, wired as `tests/unit/prompt-literal-lint.test.ts` and `bun run lint:prompts`. It uses the TypeScript compiler API over `app/web-next/{lib,app,components}/**/*.{ts,tsx}` (generated files and tests excluded, as in `i18n-lint.ts`).

Detection rules:

| Rule | Fires when |
|---|---|
| R1 message content | An object literal with `role: "system" \| "user" \| "assistant"` has a `content` that is not a `renderPrompt(...)` result and contains a string or template literal whose literal text has Hangul, or at least 4 Latin words, or a line break. |
| R2 instruction-shaped literal | In a file that imports from `lib/llm.ts`, `lib/prompts.ts` or `lib/llm-json.ts`, or in an argument that reaches a known LLM wrapper (`askJson`, `askJsonTracked`, `ask`, `buildMessages`), a literal matches an instruction pattern: English imperative openers (`Respond`, `Return`, `Output`, `Write`, `Use only`, `Do not`, `Never`, `You are`, `Answer`, `Reply`, `Choose`), `JSON:`, `JSON Schema`, or Korean imperative verb endings and the Korean words for "return" and "output" (the exact pattern list lives in the lint source). |
| R3 prompt-adjacent identifiers | A `const` whose name matches `/(instruction|prompt|system|reminder|directive)/i` is initialized with such a literal. |
| R4 wrapper escape | A function parameter typed `LlmMessage[]` or named `instruction`/`prompt` is passed a literal at any call site. |

Governance:

- **Baseline** `scripts/co-newbiz/prompt-literal-lint.baseline.json`: per-file violation counts at introduction. A file above its count, or a file not listed, fails. `--update` may only lower counts (it refuses to raise one), and the unit test pins the baseline **total** to a constant that each migration PR lowers — the same only-shrinks discipline as `i18n-lint.ts`.
- **Allowlist** `scripts/co-newbiz/prompt-literal-lint.allow.json`: entries `{ file, symbol, reason, owner, expires }`. An expired entry is a violation. The target is an empty allowlist; legitimate uses are expected to be provider plumbing that is not prose (none known today).
- The eval inventory (`scripts/eval/inventory.ts`, `CALL_RE`) is unchanged in purpose. It still maps each LLM call-site file to a suite or an exemption. A PR that changes a file's call-site count updates `tests/eval/call-sites.yaml` in the same PR.

### 5.6 Census (sizing method)

`scripts/co-newbiz/locale-debt-census.ts` (report-only, no gate) reuses the comment-stripped Korean-line scan of `i18n-lint.ts` and classifies each Korean code line by syntactic context:

| Class | Rule | Destination |
|---|---|---|
| A prompt | inside an R1–R4 lint hit | registry (English) |
| B payload prose | assigned to a payload-bound key (`note`, `summary`, `detail`, `reason`, `tolerance`, `label`, `message`, `warning`, `basis`, `pendingInputs`, `title`, `text`, `changelog`, `rationale`, `caveat`) or pushed into a payload array | `code + params` + catalogs |
| C error / diagnostic | `throw`, failure `reason`, `console.*`, envelope `message` | English developer text + `errors.<code>` (ADR-0184 §3.5) |
| D vocabulary map | `Record<string,string>` enum→label | catalogs |
| E Korean domain data | regexes and dictionaries that parse Korean source text, Korean-market search templates, country names | stays (allowlisted) |

Output: a per-file CSV `file, A, B, C, D, E` and a total line. A rough heuristic grep on `market-sizing-pipeline.ts` today gives ~331 Korean string lines, of which ~56 look like instructions and ~53 like payload-field prose; the census replaces this with a syntactic count before PR-6 is sized finally.

---

## 6. LLM output language contract

### 6.1 One directive, one place

Every `# Language` section becomes:

```
# Language
{{> _shared.language_directive}}
<optional English extras for this prompt>
```

### 6.2 `_shared.language_directive` (fragment, English)

> Write every narrative value in {{languageName}}. Keep JSON keys, enum and vocabulary values, codes, ids, marker tokens, units, numbers, URLs and citation tags exactly as specified. Keep proper nouns, company and product names, statute names and quoted source text in their original script. Do not translate verbatim quotes from the evidence.

`{{languageName}}` comes from the registry (`llmLanguageName`) for the resolved locale. For `fixed:<code>` the code's name is used; for `none` the section holds a one-line English note that no narrative is produced.

### 6.3 What is localized and what is not

| Localized (narrative) | Never localized (machine contract) |
|---|---|
| summaries, rationales, explanations, recommendations, risks, notes, minutes text, briefs, `pendingInputs` written by the model, labels the model invents | JSON keys; enum and vocabulary values (`prompt_improvement`, `confirmed`, `Hold`, `upstream`); ids and codes (KSIC, ISO, ULIDs, `I1`); marker tokens (§6.4); numbers, units, currencies, dates in ISO form; URLs; citation tags (`[U1]`, `[N]`); **verbatim evidence quotes** (R2 quote verification depends on them); proper nouns |

### 6.4 Markers become tokens

| Legacy Korean | Token | ko catalog | en catalog |
|---|---|---|---|
| NEEDS-VERIFICATION | `[[needs_verification]]` | the legacy Korean literal | Needs verification |
| ESTIMATE-NEEDS-VERIFICATION | `[[estimate_needs_verification]]` | the legacy Korean literal | Estimate — needs verification |
| INSUFFICIENT-EVIDENCE (in narrative) | `[[insufficient_evidence]]` | the legacy Korean literal | Insufficient evidence |

- Prompts instruct the model to emit the token. The UI renders tokens through `renderMarkers(text, t)` into a marker chip from `common.markers.<code>`.
- `lib/markers.ts` exposes `hasMarker(text, code)` and `isMarkerOnly(text, code)`, which accept the token **or** any catalog value of that marker in any locale. That keeps legacy stored Korean working. Consumers move to it: `lib/universe-direction.ts:240`, `components/stages/DealStructureStage.tsx:300-312`.
- Server fallbacks write the token, not Korean: sketch route, deal-structure route, company-profile pipeline, S1 degeneracy notes.
- The `insufficient` verdict is already an enum. Its Korean label maps (`lib/brownfield-precheck.ts:11-18`, screening-draft route `:40-47`) move to catalogs as class D.
- RETRY-REQUEST is not an output marker. It becomes the English fragment `_shared.json_retry_reminder`; `tests/unit/llm-json-batching.test.ts:138-139` asserts the rendered fragment instead.
- `lib/universe-direction-rules.json` keeps its Korean derivation regexes (class E: they parse Korean text). Its `marker` entry is replaced by the token plus `hasMarker`.

---

## 7. Storage model for localized narrative

### 7.1 Options compared

| Criterion | (a) Side table `localized_content` keyed (entity_type, entity_id, field_path, locale) | (b) JSON locale map inside payloads `{"ko": "...", "en": "..."}` | (c) Per-locale columns |
|---|---|---|---|
| Extensible without code or schema change | yes — a locale is a row value validated by `md_locale` | yes | **no** — a migration per language |
| Immutability (ADR-0005) | payload stays byte-identical; new locales append rows that reference the immutable version | **breaks it** — filling a locale later mutates an immutable version row and its hash | breaks it |
| Reader blast radius | none until a reader opts into the overlay (§7.5); MCP, RAG, reports and AI-2nd keep reading the payload | every payload reader must change string → map | every reader |
| Provenance and status per locale | first-class columns | nested metadata in JSON | extra columns per locale |
| Query and index (coverage, stale scan, backfill) | indexed SQL | JSON scans over every payload | simple, but fixed |
| Migration reversibility (ADR-0014) | additive new tables; rollback drops them | payload rewrite — irreversible in place | additive, but repeated per locale |
| Backfill of existing Korean | insert source rows; payloads untouched | rewrite every payload | rewrite |

**Decision: (a).** (b) is rejected because it mutates immutable versions and changes the shape of every payload reader. (c) is rejected because it is not extensible.

### 7.2 Schema (one additive migration, `@reversible: true`)

```sql
CREATE TABLE md_locale (
  code TEXT PRIMARY KEY NOT NULL,                       -- BCP 47, mirrored from i18n/locales.json
  status TEXT NOT NULL CHECK (status IN ('active','preview','retired')),
  synced_at TEXT NOT NULL
);

CREATE TABLE localized_content (
  id TEXT PRIMARY KEY NOT NULL,                         -- ULID
  entity_type TEXT NOT NULL,                            -- e.g. 'market_sizing_version'
  entity_id TEXT NOT NULL,
  field_path TEXT NOT NULL,                             -- RFC 6901 JSON Pointer into the entity payload
  locale TEXT NOT NULL REFERENCES md_locale(code),
  content TEXT NOT NULL,
  is_source INTEGER NOT NULL CHECK (is_source IN (0,1)),
  provenance TEXT NOT NULL CHECK (provenance IN ('generated','machine_translated','human_edited')),
  status TEXT NOT NULL CHECK (status IN ('fresh','stale')),
  source_hash TEXT NOT NULL,                            -- sha256 of the source-locale content this row derives from (= content_hash for a source row)
  content_hash TEXT NOT NULL,
  prompt_key TEXT,                                      -- registry key that produced it (generation or translation)
  llm_call_id TEXT,                                     -- llm_call_log.id when produced by a model
  created_by TEXT NOT NULL,                             -- calling user, or the system actor of a job (agents hold no accounts)
  created_at TEXT NOT NULL,
  superseded_at TEXT,
  superseded_by TEXT REFERENCES localized_content(id)
);
CREATE UNIQUE INDEX ux_localized_current ON localized_content(entity_type, entity_id, field_path, locale) WHERE superseded_at IS NULL;
CREATE INDEX ix_localized_entity ON localized_content(entity_type, entity_id, locale) WHERE superseded_at IS NULL;
CREATE INDEX ix_localized_status ON localized_content(status, locale) WHERE superseded_at IS NULL;
-- Content is append-only: a trigger aborts any UPDATE of content, content_hash, locale, field_path, entity_*,
-- is_source, provenance or source_hash. Only status and superseded_* may change.

ALTER TABLE app_user ADD COLUMN preferred_locale TEXT REFERENCES md_locale(code);
ALTER TABLE market_sizing_analysis ADD COLUMN output_locale TEXT REFERENCES md_locale(code);
```

- `entity_id` is polymorphic and carries no FK, like `audit_log` targets. A read-only orphan scan joins it to the owning tables. The table is registered in the retention registry (`db/lib/retention-registry.ts`) and follows its parent entity's retention.
- Rollback SQL drops the two `ALTER` columns, the indexes, the trigger and the two tables. The official rollback path stays a pre-migration backup restore (ADR-0014).
- The `md_locale` FK replaces a `CHECK (locale IN (...))`, which would need a migration per language.

### 7.3 Field manifest

`lib/localization/manifest.ts` declares, per `entity_type`, the JSON-Pointer patterns of narrative fields, e.g. `market_sizing_version`: `/stepSummaries/*/summary`, `/marketDefinition/narrative`, and others listed in PR-7. Verbatim evidence quotes, numbers and codes are never in a manifest. Writers call `localizedFields(entityType, payload)` to extract `{path, text}` pairs. Because versions are immutable, array indices in paths are stable.

### 7.4 `md_locale` sync

`scripts/co-newbiz/sync-locales.ts` upserts the registry into `md_locale`. It sets `retired` instead of deleting (FK history) and is called by `db/migrate.ts` after migrations. A unit test asserts `md_locale` equals the registry. Adding a language is data, not schema.

### 7.5 Read path

- `resolveLocalized(entityType, entityId, requested)` loads all current rows for the entity in one indexed query. Per field it walks: requested locale → registry `fallback` chain → `defaultLocale` → the source locale. It returns `{ text, locale, provenance, status, isFallback }`.
- `overlayLocalized(payload, entityType, entityId, locale)` returns a copy of the payload with manifest fields replaced, plus `_localization: { requested, served: {path → locale}, fallbacks, stale }`. The stored payload is never modified.
- API: stage GET routes accept `?locale=` (default: `resolveRequestLocale`) and return the overlay. MCP `get_*` tools pass the user's locale.
- UI: `LocaleFallbackBadge` (an existing chip component and semantic tokens; design-system review in PR-8) appears on a field or section when `isFallback`, `status = 'stale'`, or `provenance = 'machine_translated'`. Examples: "Shown in Korean — English not available yet", "Machine-translated", "Out of date — source changed". When a field is missing, the UI calls `POST /api/localization/requests` once; the GET stays free of side effects.

### 7.6 Status and provenance rules

- Source rows: `is_source = 1`, `provenance = generated` (model in that locale) or `human_edited`.
- Translations: `machine_translated`, `source_hash` = hash of the source row they came from.
- **Stale**: when a new source row supersedes the old one (a human edits a mutable draft), every non-source row whose `source_hash` differs is marked `stale` in the same transaction. If eager localization is on, a re-translation job is enqueued.
- **Precedence**: a `human_edited` row is never overwritten by a machine translation. When its source changes it becomes `stale`, and a fresh machine translation is offered as a suggestion, not applied.
- If a person edits a non-source locale of a mutable artifact, that row becomes `human_edited` but **not** the source. Source changes only through the artifact's own edit path.
- Immutable versions (`market_sizing_version` and the other `*_version` tables) never get a new source row. Their non-source rows can be superseded (a re-translation) but never stale.

### 7.7 Backfill of existing rows

`scripts/co-newbiz/backfill-localized-source.ts` (dry-run by default; backup, reversible manifest, `--rollback`, idempotent, one audit entry; the pattern of `backfill-external-cagr-null.ts`). It inserts `is_source = 1, locale = 'ko', provenance = 'generated', status = 'fresh', created_by = 'backfill:llm-output-locale'` rows for the manifest fields of existing versions. Before this ADR every prompt pinned Korean, so `ko` is the factual source locale. It never runs against the live database without the dba-run procedure; agents never touch Docker 7749.

---

## 8. Deterministic text: code + params (P3)

- **Write path**: payload fields that today hold code-built prose store `{ "code": "payload.s1.source_note.web_extract_unverified", "params": { "count": 7 } }` (or a sibling `…Code`/`…Params` pair where the field must stay a string for older readers). No localized prose is stored. Catalog keys live under `payload.<stage>.*` in every locale catalog, with ICU parameters.
- **Read path**: UI components render `t(code, params)`. Non-UI consumers (MCP output, report composer, AI-2nd review artifact, RAG brief text) render server-side with next-intl `createTranslator` over the registry catalogs in the consumer's locale. `lib/committee-turns.ts:31` already imports `locales/ko.json` on the server, so this is an existing pattern.
- **Legacy versions** (written before the change, prose only):
  1. An exact-match recognizer maps fixed legacy constants (for example the three tolerance texts at `market-sizing-pipeline.ts:1031-1033`) to their codes at read time.
  2. Other legacy prose fields are rendered as stored, with a language badge ("Korean") and the action "Re-run in English", which creates a new version under ADR-0005. Legacy prose paths are added to the manifest as `legacyProseFields` so the localization job can machine-translate them, giving old versions an English rendition without a re-run; existing S1 results are backfilled this way after a dry-run cost estimate (decided 2026-12-16, Q3).
- Stored Korean enum codes (`linked_relation`) stay as stored codes and render through the catalog. Changing stored code values is out of scope.

---

## 9. Generation policy

### 9.1 Source of truth

The **requester's locale at creation** (§4) is the source locale of every artifact. The LLM generates narrative directly in it. Deterministic text is codes, so it has no source locale.

### 9.2 Filling the other locales — options

| Option | Cost | Latency | Consistency | Verdict |
|---|---|---|---|---|
| Eager multi-locale in the **same** LLM call (`{"ko": …, "en": …}` per field) | output tokens × N locales; every JSON contract changes; truncation risk grows with N — the batching module exists because wide JSON already truncates (`lib/llm-json.ts:5`) | none extra | good | **rejected** — does not scale with the locale count and changes all 50 contracts |
| **Async translation job** after the source is written (`execution_job` kind `localize_artifact`, resource class `llm`) | narrative fields only, once per locale; can later use a cheaper model | seconds to minutes after creation; the source locale is available at once | translation of one analysis, so numbers and conclusions match; a validator enforces it | **chosen** |
| On demand at first view | lowest when rarely viewed | view-time latency; a GET would need side effects | same as async | kept **only** as the fallback trigger (`POST /api/localization/requests`) and for locales with `eagerLocalization: false` |

### 9.3 Localization job

- Input: entity, target locale, the source rows. Prompt: registry key `i18n.localize_fields` (agent `i18n-specialist`; decided 2026-12-16, Q6), `localePolicy: fixed:<target>`. Fields go as a JSON map `{path → text}`; the reply is the same map.
- **Validation before any row is written**:
  - same key set;
  - identical multisets of numbers, marker tokens, URLs and citation tags;
  - no text added outside the source;
  - target-script plausibility (for example no Hangul run longer than a proper-noun threshold in `en`).

  On failure: one retry with `_shared.json_retry_reminder`. If the retry also fails, the job fails visibly and no row is written.
- Idempotent: it skips fields whose current target row is `fresh` with a matching `source_hash`. It is resumable and has per-run token caps (as in the AI-2nd monthly cap pattern).
- Run-ledgered with `detail.outputLocale` and `detail.entityType`.

### 9.4 Adding a new locale later

1. Add the registry entry with `status: "preview"` and the catalog file. `sync-locales` adds the `md_locale` row. Catalog parity tests now require the new catalog.
2. In the Flow Console, dry-run `i18n.localize_fields` into the new locale on sample artifacts (§10), and compare it with the existing locales.
3. Run `scripts/co-newbiz/localize-backfill.ts --locale <code> --entity <type> --dry-run`, which reports counts and estimated cost. Then run it for real as a resumable `execution_job` batch with a token cap.
4. Flip the entry to `active`. No code change at any step.

---

## 10. Flow Console and `pm.flow_suggest`

- **Dry-run coverage**: because user templates and fragments become registry entries, the console can select a `user_template` (as a variant of its parent) and override its text as well as the system text. `DryRunContext` gains `templateOverride` and `outputLocale`. Prompts move out of code into the registry, so they become dry-runnable without any per-prompt work.
- **Locale compare mode**: one session runs the **same** prompt and input in two locales (default ko vs en) and shows the outputs side by side, with run-ledger rows tagged `detail.outputLocale`. This is the manual verification step for every migration PR in §12.
- **Dry-run outputs are not stored per locale.** They are ephemeral session results in the session's chosen locale.
- **`pm.flow_suggest`**:
  - `improvedSystem` is always English. Its Output contract says so, and the server runs the generator's machine bar (Hangul ban, skeleton, headings) on it before the proposal is shown as appliable. A failing proposal is shown with its violations and cannot be applied.
  - `rationale` and the `candidateAgents[].rationale` values follow the viewer's request locale.
  - Proposals are not persisted, so they get no localized rows.
  - Console overrides that contain Hangul get a warning in dry-run sessions and are blocked from apply-to-repository.

---

## 11. Test strategy

### 11.1 Prompt registry

- **Registry bar unit test**: for every entry and fragment, no Hangul outside the transitional allowlist; no allowlist entry past `expires`; every `prompt` entry has `# Language` equal to the directive include plus English extras; every placeholder is declared; every fragment resolves.
- **Directive test**: for each registry locale, `renderPrompt(key, { outputLocale })` puts that locale's `llmLanguageName` in the system text. `fixed:en` always renders English. `none` has no directive. `search_market` ignores `outputLocale`.
- **Template-hash stability**: `templateHash` is equal across locales and changes when the template changes.
- **Prompt-literal lint**: green against the baseline; fixture files prove that R1–R4 fire, that the baseline cannot rise, and that an expired allowlist entry fails.
- **Snapshot**: the existing `s6-universe-prompt` snapshot is regenerated in the PR that migrates S6, never silently.

### 11.2 Output and markers

- `hasMarker`/`isMarkerOnly` accept the token and every catalog value of the marker in every registry locale.
- `renderMarkers` output for ko and en.
- Translation validator: rejects a dropped number, an altered URL, a missing marker token, or an added key.

### 11.3 Golden and eval

- Golden cases are structured and Hangul-free today, so they stay locale-neutral.
- `scripts/eval/llm-suites.ts` gains an optional locale matrix (`--locales ko,en`). A suite passes per locale on its structured expectations; narrative is not scored on wording.

### 11.4 Locale extensibility

- **Third-locale test (config-level)**: inject a registry with an extra `{ code: "ja", status: "preview", fallback: ["en","ko"] }` and an in-memory catalog through a test seam. Assert that:
  - cookie and `Accept-Language` negotiation resolve `ja`;
  - `renderPrompt` uses "Japanese";
  - the `md_locale` sync includes `ja`;
  - `resolveLocalized` falls back `ja → en → ko` with `isFallback`;
  - the localization job lists `ja` only when `eagerLocalization` is true;
  - catalog parity demands `ja` keys.

  No production code is edited for any of this.
- **Closed-union lint**: no new `"ko" | "en"` union types or `=== "en"`/`=== "ko"` locale comparisons outside `i18n/` and the allowlisted search-language modules.
- **Coverage test (required fields)**: build a fixture artifact through the real write path with a fake LLM and run the localization job with a fake translator. Assert that every active locale has exactly one current row for every manifest field. A negative case deletes one row and expects `checkLocaleCoverage()` to fail. The same function powers a read-only ops report (`scripts/co-newbiz/locale-coverage.ts`).

### 11.5 S1 acceptance (the user's symptom)

1. **Render test** (`tests/unit/s1-render-locale-en.test.ts`): render the S1 result area — anchor, growth tab, consensus line, warnings, step summaries, source notes — with `locale = en`, a fixture version written with codes, and `localized_content` `en` rows. Assert that the rendered text contains **no Hangul** outside nodes marked `data-i18n-exempt="user-data"`. Those nodes wrap industry names entered by users, source titles, verbatim quotes and company names, and must be marked at the component level.
2. **Legacy render test**: a pre-change fixture version shows its legacy prose with the Korean badge and the re-run action, and the fixed constants are recognized as codes.
3. **E2E** (`tests/e2e-visual`, dev server on port 7748 with a seeded test database — never 7749): cookie `NEXT_LOCALE=en`, open the S1 market analysis page of a seeded English-generated analysis, and assert no Hangul in the result container except exempt nodes. Then switch to `ko` and assert that ko narrative or a fallback badge appears.
4. **Write-path test**: an S1 rerun requested with locale `en` (fake LLM) stores `market_sizing_analysis.output_locale = 'en'`, writes source rows in `en`, stores deterministic fields as codes, and enqueues one `localize_artifact` job for `ko`.

---

## 12. PR-by-PR plan

Sizes: S < 300 changed lines, M 300–1,000, L > 1,000. Every PR carries its own design-gate evidence, keeps `bun scripts/audit.ts`, i18n-lint (shrink with `--update`) and the eval inventory green, and is verified in the Flow Console compare mode (ko vs en, same input) for every prompt it moves. Order: **schema first, then write path, then read path, then S1 end to end**, then the remaining waves.

| PR | Scope | Size | Owner(s) | Risks / notes |
|---|---|---|---|---|
| 0 | This design + ADR-0230 (Accepted) | docs | platform-lead | — |
| 1 | Locale registry SSOT (`i18n/locales.json`), `config.ts` derived from it, `negotiateLocale` extracted, switcher reads registry, parity test iterates registry, third-locale config test, closed-union lint | S | i18n-specialist, frontend-engineer | `Locale` type widening touches about 160 importers at the type level only; behavior unchanged |
| 2 | Migration: `md_locale`, `localized_content` (+ trigger, indexes), `app_user.preferred_locale`, `market_sizing_analysis.output_locale`; `sync-locales.ts` in `db/migrate.ts`; retention registry entry; ERD/schema docs | M | data-architect (design), dba (execution review), release-engineer (ordering) | Additive and `@reversible`; partial unique index and trigger checked on SQLite; no behavior change |
| 3 | Prompt registry v3: `kind`/`params`/`localePolicy`, template renderer, `renderPrompt`, `_shared.language_directive` and the other shared fragments, all 50 `# Language` sections → directive; generator bar v3 (Hangul ban + transitional allowlist); prompt-literal lint + baseline; census script. **All call sites pass `defaultLocale`**, so output stays Korean and behavior is unchanged. | L | backend-engineer; security-engineer review of the data-fencing renderer | Prompt text changes on all 50 keys (the language section only); ko dry-run spot checks on 5 high-traffic keys |
| 4 | Request and enqueue locale plumbing: `resolveRequestLocale`, `PUT /api/me/preferences`, switcher persists preference, MCP REST client forwards `locale`, `submitJob` and S1 analysis capture `outputLocale`, committee meta capture, scheduled-run rule | M | backend-engineer, frontend-engineer | MCP body hint and description updated (no new tool); token users without a preference stay `ko` |
| 5 | Flow Console: `templateOverride`, `outputLocale`, ko/en compare mode; `pm.flow_suggest` English `improvedSystem` + machine-bar validation + rationale in viewer locale; `pm.dry_run_sample_input` fragment | M | backend-engineer, frontend-engineer | The verification tool for PRs 6+ ships first |
| 6 | **S1 write path — prompts**: all S1 instruction prose → registry (English) — `market-sizing-pipeline.ts` (19 `askJson` templates, summarize, KSIC, value-chain position, R2 extraction), `s1-search-assist.ts`, `s1-query-expansion.ts`, `lib/llm-json.ts` retry reminder, `lib/llm.ts` structured instruction/repair; S1 calls pass the analysis `output_locale` | L (split 6a pipeline / 6b search-assist + query expansion + llm-json if over ~1,500 lines) | backend-engineer; market-intelligence-agent review of prompt semantics | Model behavior drift when instructions switch to English; mitigated by ko compare dry-runs on a fixed S1 fixture before merge; `templateHash` discontinuity in cost attribution is expected and noted |
| 7 | **S1 write path — deterministic + markers + storage**: S1 payload prose → `code + params` (`payload.s1.*` in ko/en catalogs) — tolerance, `externalNote`, source notes, degeneracy notes, fallback summary, `pendingInputs`, warnings, changelog, `confidence_basis`; marker tokens and `lib/markers.ts`; S1 manifest; source rows written to `localized_content` in the same transaction as the version; payload `meta.outputLocale` | L | backend-engineer, i18n-specialist (catalog text) | Older readers of string fields: use sibling `…Code` fields where a field must remain a string; MCP output renders codes server-side |
| 8 | **Read path**: `localize_artifact` job + `i18n.localize_fields` prompt + validator; `resolveLocalized`/`overlayLocalized`; `?locale=` on S1 GET; `POST /api/localization/requests`; `LocaleFallbackBadge` | M | backend-engineer, frontend-engineer, design-system-agent (badge conformance), security-engineer (translation validator, prompt injection via source text) | GET stays side-effect free |
| 9 | **S1 end to end**: S1 components render codes and overlaid narrative; `data-i18n-exempt` marking; legacy recognizer and badge + re-run action; render, legacy, write-path and e2e acceptance tests (§11.5) | M | frontend-engineer | Acceptance gate for the user's symptom |
| 10 | S1 backfill: ko source rows for existing versions (dry-run → dba run); then `localize-backfill --locale en --entity market_sizing_version` after a console dry-run sample | S | backend-engineer (script), dba (execution) | Live-database runs only through the dba procedure; cost reported by dry-run first |
| 11 | Wave (b): `lib/agent-chains.ts` inline prompts → registry (removes a banned role assignment) + its deterministic fallbacks → codes | M | backend-engineer | — |
| 12 | Wave (c): committee — all `committee.*` on session locale (the convener's locale, Q4 decided 2026-12-16; retires topic-language rule), `committee-turns`/`committee-chair` prose → registry and codes, minutes localized rows | L | backend-engineer | — |
| 13–15 | Wave (d): route-level builders by stage group — S2–S5, S6–S8, S9–S12 (each moves the route's prompt prose to registry templates, converts deterministic payload prose to codes, adds the entity to the manifest and `localized_content` writes, updates `call-sites.yaml` if counts change) | L each | backend-engineer, frontend-engineer | Biggest volume; i18n-lint baseline shrinks per PR |
| 16 | Wave (e): remaining markers and class B/D residue; prompt-literal baseline = 0, allowlist empty, generator transitional allowlist removed; `systemMessage()`/`promptSystem()` removed | M | backend-engineer | Hard bar from here on |

---

## 13. Seam review (platform-lead)

| Seam | Decision | Anchor |
|---|---|---|
| UI ↔ API | Locale travels by cookie today; API reads it through `resolveRequestLocale`, never through next-intl internals | `i18n/request.ts:52-58` |
| API ↔ jobs | Locale captured at enqueue, persisted on the run row or job payload | `rerun/route.ts:376`; `execution-jobs.ts:63-91` |
| API ↔ MCP | explicit `locale` query pass-through (plus `Accept-Language` compatibility header) + profile preference when omitted; no new tool or route | `rest-client.ts:56`; `in-process-port.ts`; ADR-0011/0154 |
| DB ↔ versioning | Side table; payload immutable | ADR-0005 |
| LLM ↔ run ledger | `detail.outputLocale`, `templateHash` over registry source | `lib/llm.ts:814-828`; ADR-0155 |
| Money convention | untouched — no money column in this change | ADR-0061 |
| Audit | Backfills append one audit entry each; `localized_content` content is append-only (trigger) | ADR-0012 |
| MCP ↔ DB | unchanged — MCP stays REST-only | ADR-0011/0070 |

---

## 14. Decisions (owner, 2026-12-16)

All eight questions were decided by the owner on 2026-12-16; each decision matches the recommendation that was put to the owner.

| # | Question | Decision (2026-12-16) |
|---|---|---|
| Q1 | Should non-source locales be filled eagerly for every new artifact (cost on every run) or only on first view? | **Eager async** for `active` locales (`eagerLocalization: true`); on-demand for rare or future locales. |
| Q2 | Should a viewer in another locale see machine translations immediately, or only after a person approves them? | **Show immediately with a "Machine-translated" badge.** Gate and investment decisions stay with people, and the badge keeps provenance visible. |
| Q3 | Should legacy versions (pre-change Korean prose) be machine-translated by the backfill, or only shown with a Korean badge and a re-run action? | **Machine-translate existing S1 results** with the backfill in PR-10, after a dry-run cost estimate, so English users can read old analyses without re-running web research. |
| Q4 | Committee deliberations: follow the convener's locale (new) or keep "follow the topic language" (current)? | **Convener's locale**, with minutes localized like other artifacts. One rule for the whole system. |
| Q5 | When a person edits text in a non-source locale, should that edit become the new source? | **No.** The edit is marked `human_edited`, does not become the source, and is never overwritten by machine translation. The source changes only through the artifact's own edit path. |
| Q6 | Which agent owns the translation prompt `i18n.localize_fields`? | **`i18n-specialist`** (rostered, medium tier). Revisit a cheaper model when per-call model selection exists. |
| Q7 | Should the default locale for callers with no preference (scheduled runs, tokens without a profile value) stay `ko`? | **Yes — `ko`.** Callers with no locale (scheduled runs, tokens with no stored preference) default to `defaultLocale: ko` in the registry (ADR-0184 D2 unchanged). |
| Q8 | Do PDF and report exports follow this model now, or stay under the separate ADR-0108 document-body decision? | **Reports built from stage payloads follow this model automatically** (server-side code rendering + overlay). Wiki and library document bodies stay out of scope under ADR-0108. |

---

## 15. Out of scope

- Translating wiki, library, handbook or PDF **document bodies** (ADR-0108 future decision).
- Changing stored Korean enum codes (`linked_relation`).
- Per-call model selection for cheaper translation.
- RTL layout (the direction map seam already exists).

## 16. Superseded or amended decisions

- **Prompt-standard D3** (`2026-10-25-agent-assignment-prompt-standard-design`, Korean output pin; Hangul allowed in `# Language`/`# Output contract`): amended. Output follows the resolved locale, and the registry is Hangul-free.
- **i18n design §4 last bullet** ("stage payloads … stay Korean"): superseded for stage payloads and LLM narrative. ADR-0184 decisions 1–5 otherwise stand.
- **ADR-0228 legacy rule** ("versions stored earlier render their stored note unchanged"): generalized by §8 (legacy recognizer + badge).
