# S1/market marker token render fix (design 2026-12-18)

## Problem

PR #1273 fixed marker-chip rendering only on the S8 decision tab. S1/market and
intake surfaces still displayed raw marker tokens (`[[needs_verification]]`,
`[[estimate_needs_verification]]`, `[[insufficient_evidence]]`):

- deterministic catalog prose (`payload.s1.degeneracy.group` / `fallback`,
  `payload.s1.chain_direction.*`, `payload.s1.related_candidates.*`) contains
  marker tokens in both locale catalogs, and `renderProseValue(...)` returned
  them as plain strings;
- model narrative fields (step summaries, claims, notes, rationales, evidence,
  warnings, candidate notes, sketch/source strings) were rendered raw;
- server prose helpers (`translateProseValue`, `translateProseRef`,
  `translateStoredColumn`, `localizeProseDeep`, `renderProseListServer`) could
  return raw marker tokens to API/MCP consumers.

## Approach (display-only)

- `lib/markers.ts`: add `renderMarkersPlain(text, t)` for non-JSX attributes
  (`title`, `aria-label`), React keys and input display; keep `renderMarkers`
  as the chip renderer. Both share one marker splitter.
- New `lib/localization/prose-ui.ts` UI helpers: `renderProseMarkers`,
  `renderProsePlain`, `renderProseListMarkers`, `renderSummaryMarkers`,
  `renderTextMarkers`. Plain text without markers is returned unchanged.
- S1/market components (MarketReport, SizingAnalysisTabs, SizingGrowthTabs,
  SizingStructureTab, SizingCharts, SizingMarketTabs, GeographyTables,
  GrowthBannerViews, PinningViews, SizingRegionalModelInputs,
  SizingSourceDecisions, SizingExternalDataTab, SizingGeographicEvidence,
  PublisherSeriesReview, CalibrationPanel/Proposals/Escalation,
  EvidenceReviewSummary, LinkCandidatesModal) render prose/narrative via the
  marker-aware helpers. Attributes and keys use `renderProsePlain` /
  `renderMarkersPlain`.
- Sibling views using the same helpers/routes: EntryMarketDerivationPanel,
  EntryMarketFlow, TargetScopeEditor, SketchCanvas/ScenarioPremises,
  EntryStrategySection, route-decision FactGrid, GreenfieldStage
  recommendation block, OpportunityFunnelStage, opportunity detail page,
  ProfileSwotTab, ProfileBasicTabs.
- `lib/localization/server-prose.ts`: `translateProseValue`,
  `translateProseRef`, `translateStoredColumn`, `localizeProseDeep` and
  `renderProseListServer` apply `renderMarkerTokensPlain` (tokens plus legacy
  catalog labels) to rendered strings; stored payloads are never mutated.

## Constraints

- Display-only: stored payloads, prompts and editable model data keep their raw
  tokens; only rendered output changes.
- Attribute values never receive React elements.
- No catalog changes; existing scoped translators remain intact.

## Tests

- `tests/unit/s1-market-marker-render.test.ts`: ko/en rendering for
  SizingValidateTab (deterministic degeneracy + step summary + pending inputs),
  SizingRiskTab, SizingQualitativeTab, SizingCompetitiveTab, SizingSizeTab,
  VersionBar, LinkCandidatesModal, EntryMarketDerivationPanel,
  SketchCanvas/ScenarioPremises, plus unchanged ordinary-text case.
- `tests/unit/markers.test.ts`: `renderMarkersPlain` attribute/plain-text case.
- `tests/unit/s1-prose-codes.test.ts`: server prose helpers never leak raw
  tokens (rendered prose, stored column, deep localization, list server) and
  stored payloads stay untouched.
- Updated `agent-chains.test.ts`, `localization-api.test.ts` and
  `region-adjustment-display.test.ts` expectations for localized marker labels
  and marker-wrapped display source.
