---
lang: en
status: Accepted (2026-12-16; approved by the user 2026-12-16)
date: 2026-12-16
---

# ADR-0229: Automatic English industry name — `name_en` accepted on PATCH, LLM suggestion on create/rename, no provenance column

- Status: Accepted (2026-12-16; approved by the user 2026-12-16)
- Date: 2026-12-16
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (the S1 report that a renamed industry kept a Korean `name_en` and produced mixed-language English queries)
- Reviewers: platform-lead (route contract, MCP body change); backend-engineer (route, suggester, backfill); frontend-engineer (editor field); security-engineer (LLM output validation, audit provenance); dba (backfill execution on the live database)
- Design of record: `docs/designs/2026-12-15-industry-name-en-auto-design.md` (spec `2026-12-15-industry-name-en-auto`)
- Related: ADR-0226 (industry partial update and the `update_market_industry` tool — **this ADR extends its body contract with `name_en`; ADR-0226's decisions are otherwise unchanged**), ADR-0128 / ADR-0183 (LLM entry points declare an agent and are run-ledgered), ADR-0154 (shared MCP registry), ADR-0012 (audit log append-only), ADR-0014 (migration discipline — none needed), ADR-0011 (MCP is REST-only)
- ADR trigger: API contract change on an existing route (`PATCH …/industry/{industryId}` gains `name_en` and `400 invalid_name_en`; `POST …/analyses` gains optional `name_en`), a new LLM prompt key, and a change to the MCP tool body; no DB schema change, no migration.

## Context

`md_industry.name_en` is `NOT NULL` and was filled by copying `name_ko` at creation; no route or screen could change it. S1 English search prefers a Latin `name_en` and skips a Hangul one (`chooseIndustryTerm`), so a renamed or newly created Korean industry produced mixed-language English queries (the Korean name for "OT security" followed by `market size 2026`). Display tags such as the Korean demo tag in square brackets, when part of a stored name, also reached the query text. The ADR-0226 contract had no way to express an English name.

## Decision

1. **`PATCH /api/market-overview/industry/{industryId}` accepts `name_en`** (alone or combined with the other three fields). A string — trimmed, 1–120 characters, no Hangul/CJK, no control characters — is stored as given and always wins. `null` requests an automatic suggestion. Any other value, an empty/whitespace string, an over-long string or Hangul answers `400 invalid_name_en`. The 200 response keeps its row shape and adds `meta.name_en_source` (`explicit`, `llm`, `latin_passthrough`, `unchanged`). `POST /api/market-overview/analyses` accepts the same optional `name_en` for a new industry.
2. **Suggestion through the existing LLM entry point.** New prompt key `s1.industry_name_translate` (agent `market-intelligence-agent`, activity `S1.market-research`) is called with `completeOrFallback`, so the call is declared to the PM gateway and recorded in `llm_call_log`. The input is the Korean name with display tags stripped; a Latin-only name passes through with no call. The output is re-validated server-side (Latin-only, ≤120 characters, no quotes/newlines/control characters/Hangul, a letter present; edge quotes, trailing period and tags removed). Any failure or an 8-second timeout yields "unavailable" and the stored value is kept (creation keeps `name_ko`, the `NOT NULL` fallback). The output is a proposed display/search term, not evidence, and a person can overwrite it.
3. **When it runs.** (a) On creating a new industry when no explicit `name_en` is given. (b) On a PATCH that changes `name_ko` with no `name_en` in the body **and** a stored `name_en` that is not human-set. (c) On `name_en: null`.
4. **"Not human-set" is a rule, not a column.** A stored `name_en` is auto-managed when it is empty, equals the previous `name_ko`, contains Hangul, or equals the value the auto-suggester last wrote — read from `audit_log` (`md_industry.name_en_llm_fill`, target `industry:<id> name_en=<value>`), superseded by any later `md_industry.name_en_set`. Otherwise a rename leaves `name_en` alone.
5. **Audit.** An LLM-derived write appends `md_industry.name_en_llm_fill`; an explicit write appends `md_industry.name_en_set`; actor is the calling user (agents hold no accounts of their own, FR-SEC-08). Both append-only (ADR-0012).
6. **S1 queries never contain display tags.** `chooseIndustryTerm`, `selectAliases` and `buildExpansionPrompt` strip `[…]`, `【…】`, `［…］` and a parenthetical that is entirely a known tag word (the Korean words for demo, test, sample, example, temporary and virtual, plus `demo`, `test`, `sample`, `example`, `dummy`, `mock`, `draft`, `temp`) from names and aliases, in Korean and English queries. Real qualifiers such as `(ESS)` are kept.
7. **Editor field.** The inline S1 industry editor shows and edits the English name with helper text; it sends `name_en` only when changed, `null` when cleared, and refuses Hangul client-side (the server enforces it too).
8. **MCP.** `update_market_industry`'s body hint and description state `name_en`; the tool remains a REST client of the same route (ADR-0011), `write` scope, no new route.
9. **One backfill script**, `scripts/co-newbiz/backfill-industry-name-en.ts`: candidates are rows whose `name_en` contains Hangul; dry-run by default (list only), `--suggest` previews, `--apply` requires explicit `--db-path` and `--backup-dir`, backs up first, writes a rollback manifest, updates in one transaction guarded by the prior value, and appends provenance and summary audit rows. Not run against the live database by this change.
10. **No database change.** No migration, no new column, no row rewrite by the code change itself.

## Alternatives considered

- **A `name_en_source` provenance column.** Rejected: needs a migration, an ADR and a backfill for a signal the data already carries — legacy copies equal the old `name_ko` or contain Hangul, and automatic values are recorded in the append-only audit log. The rule's residual error (a person typing exactly the last automatic value is still auto-followed) loses nothing because the value is identical, and the audit-pruning failure mode degrades to "preserved", not "overwritten".
- **Rule without the audit lookup** (auto-update only when equal to old `name_ko` or Hangul). Rejected: after the first suggestion the stored value looks human-set, so the next Korean rename leaves a stale English name — the exact complaint.
- **Always overwrite `name_en` on a rename.** Rejected: destroys a person's deliberate English term.
- **Translate in the UI or a client-side dictionary.** Rejected: the route and MCP callers need the same behaviour, and a static dictionary cannot cover free-form industry names.
- **Block creation/rename on suggestion failure.** Rejected: the suggestion is an enhancement; the write must never depend on an LLM being reachable (the platform's "complete without an LLM" invariant).
- **Fire-and-forget suggestion after the response.** Rejected for now: the PATCH response is the confirmation the editor shows; the suggester is bounded by an 8-second timeout and is skipped entirely for Latin-only names and for renames of human-set values.
- **Strip every parenthetical as a tag.** Rejected: `(ESS)`, `(OT)` are part of real names; only an all-tag-word parenthetical is stripped.

## Consequences

- **A renamed industry's English name follows automatically** until a person sets it; an explicit value always wins and can be re-requested with `null`.
- **Request latency.** Creating an industry, or renaming one whose English name is auto-managed, waits up to the LLM call (about 2–3 s observed, 8 s cap). No LLM configured → immediate fallback.
- **Test hermeticity.** Route tests that create industries stub the translator (`setIndustryNameEnTranslator`); on a developer machine whose repo-root `.env` configures an LLM, an unstubbed creation test would call the provider. Two existing suites (`market-overview-ksic`, `linked-analysis-chaining`) were updated to stub it.
- **Error codes are stable**: `400 invalid_name_en` joins the ADR-0226 set.
- **MCP surface**: the tool count is unchanged; the body hint and description grow by one field.
- **Live-data effect**: all 22 industries in a snapshot of the live database have a Hangul `name_en`; a dry-run with suggestions on that snapshot produced a valid English name for all 22. Applying it is a separate, DBA-backed operation.
- **Rollback**: a code revert; stored values written by the new paths remain valid English names and the backfill has its own manifest rollback.

## Test contract

`tests/unit/industry-name-en.test.ts` (pure helpers, suggester validation and fallback, creation, the PATCH matrix: explicit / null / auto-follow / human-set preserved / provenance chain / unavailable suggestion / unchanged name / authorization), `tests/unit/industry-name-en-ui.test.ts` (editor render in ko and en, accessibility wiring, catalog parity, PATCH bodies), `tests/unit/industry-name-en-backfill.test.ts` (dry-run, `--suggest`, apply, idempotence, rollback, CLI guards — temp database, injected translator), `tests/unit/s1-query-expansion.test.ts` (tag stripping in queries and the expansion prompt), `tests/unit/mcp-stage-tools.test.ts` (`name_en` in the tool contract and forwarded bodies), plus the prompt-registry / pm-catalog / prompt-placement / flows-api / s1-llm-call-attribution pins that list prompt keys.

## Acceptance record

- Approver: pending — New Business Review Lead (PM) to approve this ADR record. The workspace owner raised the underlying request.
- Wording: the agent drafted this record from the implemented behaviour and the passing tests; it does not claim a reviewer has read it.
- Implementation status: **implemented (2026-12-16), merge via the feature PR** — `app/web-next/lib/industry-name-en.ts`, `app/web-next/lib/industry-name-en-suggest.ts`, `app/web-next/lib/s1-query-expansion.ts`, `app/web-next/app/api/market-overview/{analyses/route.ts,industry/[industryId]/route.ts}`, `app/web-next/prompts/prompts.json` (+ generated projections), `app/web-next/components/stages/market/{IndustryTable.tsx,useMarketList.ts,useMarketData.ts}`, `app/web-next/locales/{ko,en}.json`, `mcp/co-newbiz/tools/stage-tools.ts`, `scripts/co-newbiz/backfill-industry-name-en.ts`. A live-browser preview of the editor field is still outstanding (design §7 Preview).
- Implementation record: design `2026-12-15-industry-name-en-auto-design.md`; `docs/architecture/{api-spec.md,openapi.yaml,srs.md,mcp-integration.md}`; MCP user guide (en/ko); CHANGELOG entry.
