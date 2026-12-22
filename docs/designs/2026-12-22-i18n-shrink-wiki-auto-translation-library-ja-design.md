# i18n shrink batch 4, wiki auto-translation, library ja coverage and glossary aliases

- **Status**: implemented (2026-12-22)
- **Spec id**: `2026-12-22-i18n-shrink-wiki-auto-translation-library-ja-design`
- **Related**: ADR-0230 (LLM output locale), ADR-0236 (multilingual coverage), ADR-0237 (localization drain/budget), designs `2026-12-19-multilingual-coverage-design`, `2026-12-22-i18n-baseline-shrink-data-extraction-design`

## Problem

1. The shrink-only Korean literal baseline (`scripts/co-newbiz/i18n-lint.baseline.json`) still held 437 lines across 119 files, with large pure-data entries in S1 query templates, PM router patterns/tasks and citation extraction patterns.
2. Wiki source changes (`docs/wiki/ko`) did not trigger translation updates; drift metadata had to be maintained by hand.
3. The document hub (`/library`) had Japanese counterparts only for 20 of 104 document families (manuals, runbooks, guidelines), so selecting Japanese showed an almost empty list. The library page also defaulted the language filter to `all` regardless of the UI locale and kept a stale selected document when the filtered list changed.
4. Glossary `aliases` were Korean-only in the detail panel even when the UI locale was English or Japanese.

## Decision

1. **Baseline shrink batch 4**: move S1 query-expansion Korean templates, PM router keyword patterns/task labels and citation-extraction Korean regex/stopword lists to JSON data modules (`s1-query-expansion.data.json`, `pm-router.data.json`, `s1-citation-extract.data.json`); runtime behavior is unchanged. Baseline shrinks to **359 lines / 116 files** (78 lines removed; 437 → 359).
2. **Wiki auto-translation**: add `scripts/co-newbiz/translate-wiki.ts` (shared `lib/llm-translate.ts` over the registered `i18n.localize_fields` prompt + deterministic validator). It detects missing/stale pages via the drift rules, protects fenced code, inline code, links, URLs, HTML/SVG markup and marker tokens, translates SVG text nodes, rewrites internal `.md` links to canonical ids and manual links to locale counterparts, and updates drift metadata (`translated_from_hash`, `source_verified_on`, `translated_from_build`, `verified_on`, `translator`, `review_status`). `sync-wiki-projection.ts` auto-runs the translator when drift exists and an LLM provider is configured (`--no-translate` opts out; `--translate` requires a configured provider), and the `wiki:translate` script runs it directly. The default output is marked `review_status: draft` unless `--mark-reviewed` is passed.
3. **Library Japanese coverage**: add `scripts/co-newbiz/translate-library-ja.ts`. Markdown counterparts are written beside their source as `*_ja.md` with `lang: ja` and `counterpart: <source>`; YAML checklists/procedures are written under `i18n/ja/` (so source-directory validators never scan them) with only prose fields translated and a `# counterpart:` relative path comment. The script registers all new entries in `app/web-next/lib/library.generated.ts`; all 104 library families now have a Japanese document. `governance-sync.ts` excludes `_ja.md` pairs from the governance manifest scan.
4. **Library UI fix**: `/library` initializes and follows the language filter from the current UI locale, clears/auto-selects a document when the category/language list changes, and shows a localized empty state (`pages.library.emptyDocs`). `resolveCounterpartFile` in `app/web-next/lib/library.ts` now normalizes relative `..` segments so the `i18n/ja/` YAML counterparts join the counterpart graph.
5. **Glossary aliases**: keep the YAML `aliases` array as the search list, add generated `aliases_localized` maps from `glossary/aliases-localized.json` (en/ja via `i18n.localize_fields`; `scripts/co-newbiz/translate-glossary-aliases.ts` regenerates them). The glossary detail panel displays aliases in the requested locale with fallback, and `findTerm` searches localized aliases too.
6. **Japanese documentation typography**: translated Japanese markdown normalizes full-width ASCII punctuation (U+FF01–U+FF5E) to half-width forms so the repository homoglyph audit stays clean; YAML checklist/procedure counterparts carry a `# counterpart:` relative path comment so the library counterpart graph links them to their sources.

## Verification

- `bun run glossary:generate`, `bun run glossary:lint`, `bun test tests/unit/glossary-locales.test.ts tests/unit/glossary-term-locale.test.ts tests/unit/glossary-alias-locale.test.ts` — pass.
- `bun test tests/unit/translate-wiki.test.ts tests/unit/s1-query-expansion.test.ts tests/unit/s1-citation-extract.test.ts` — pass.
- `bun test tests/unit/library-locales.test.ts tests/unit/library-projection-sync.test.ts tests/unit/runbook-registry.test.ts` — pass.
- `bun scripts/co-newbiz/sync-library-projection.ts --check`, `bun scripts/co-newbiz/sync-wiki-projection.ts --check`, `bun scripts/co-newbiz/governance-sync.ts --check` — fresh.
- `bun run typecheck`, `bun run typecheck:web`, `bun run lint:i18n`, `bun scripts/verify-scripts.ts --verify` — pass.

## Residual

Machine-translated library and wiki pages remain drafts pending human review; future source edits require re-running the translation scripts.
