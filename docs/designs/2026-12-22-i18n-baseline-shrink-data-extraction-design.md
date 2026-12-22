# i18n baseline shrink — data extraction and OD-1 budget confirmation

- **Status**: implemented (2026-12-22)
- **Spec id**: `2026-12-22-i18n-baseline-shrink-data-extraction-design`
- **Related**: ADR-0230 (LLM output locale), ADR-0236 (multilingual coverage), ADR-0237 (localization drain/budget), design `2026-12-21-od1-localization-budget-and-request-only-design`

## Problem

The shrink-only Korean literal baseline in `scripts/co-newbiz/i18n-lint.baseline.json` held 909 Korean lines across 133 files. Two of the largest entries were pure domain data embedded in TypeScript source: the 249-row ISO country taxonomy (`app/web-next/lib/country-taxonomy.ts`, 250 Korean lines) and the Korean payload constants (`app/web-next/lib/ko-data-values.ts`, 29 Korean lines). The i18n lint scans TypeScript/JavaScript sources, so data kept in JSON is out of scope while remaining available to runtime code. Separately, the OD-1 localization monthly budget defaults (25 USD/month and 2,000,000 tokens/month) were documented as proposed pending owner tuning.

## Decision

1. Move `RAW_COUNTRIES` to `app/web-next/lib/country-taxonomy.data.json` and import it as a typed JSON module; the runtime registry and normalization behavior are unchanged (249 entries).
2. Move `KO_DATA`, `KO_GF_FUNDING_SOURCE_PRESETS`, `KO_GF_FUNDING_USE_PRESETS` and `KO_NARRATIVE_FIELDS` to `app/web-next/lib/ko-data-values.data.json`; `ko-data-values.ts` re-exports them and keeps `isDownstreamRelation` and `KoNarrativeField` unchanged in behavior.
3. Second batch (same day): moved the financial-source reason messages, DART account/preset maps, source-extract token aliases, company-profile crosscheck keywords, region/segment taxonomies and capability-cost cadence aliases to JSON data files; translated the counted Korean code comments in llm.ts, wiki-heading-slug.ts, playwright-search.ts, web-research.ts, capability-gap-necessity-draft.ts, committee-turns.ts and wiki.ts to English. Third batch: moved the value-chain relation maps, region-prior stoplist/direction markers, FSC attribution metadata, company-financials account aliases and company-profile pipeline query templates/claim prefixes to JSON data files. Regenerate the shrink-only baseline with `bun scripts/co-newbiz/i18n-lint.ts --update`: **909 lines / 133 files → 437 lines / 119 files**.
4. Record owner sign-off (2026-12-22) confirming OD-1 budget defaults at 25 USD/month and 2,000,000 tokens/month (environment-overridable; no numeric code change).

## Verification

- `bun test tests/unit/country-taxonomy.test.ts tests/unit/geo-bridge.test.ts tests/unit/s1-market-scope.test.ts tests/unit/s1-data-foundation-migrations.test.ts` — pass.
- `bun test tests/unit/dd-seven-domains.test.ts tests/unit/capability-ai-drafts.test.ts` — pass.
- `bun run typecheck:web`, `bun run lint:i18n`, `bun scripts/audit.ts` — pass.
- `i18n-lint.baseline.json` shrank from 909/133 to 437/119; no new entries.

## Residual

The remaining 437 baseline lines across 119 files stay shrink-only; future batches continue extracting data or moving developer prose to catalogs/English.
