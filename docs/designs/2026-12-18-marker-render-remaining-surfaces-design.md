# Marker token rendering on remaining prose surfaces (design 2026-12-18)

## Problem

The 2026-12-18 S1/market fix rendered marker tokens
(`[[needs_verification]]`, `[[estimate_needs_verification]]`,
`[[insufficient_evidence]]`) as localized chips on S1/market surfaces and the
S8 decision tab. Other screens still rendered stored rationale, alternatives,
purpose and scope prose verbatim, so raw tokens were visible on:

- the S4 route-decision tab (`DecisionTab`, `DecisionHistory`);
- the project overview (`app/projects/[id]/page.tsx`) and charter page
  (`app/projects/[id]/charter/page.tsx`) — the S4 decision rationale is copied
  into the charter purpose;
- `S8PartHeader` purpose lines;
- rationale displays in GateDecisionPanel-adjacent panels, DriverLinksPanel,
  ExecutionBaselinePanel, DdStage, IcReviewStage, BusinessCaseStage,
  TargetOverviewTabs, TargetPrecheckTab, FinancialAnalysisPanel,
  CapabilityJudgementDialog, GoalsPanel, WaccPanel, DealShapePanel,
  DealShapeRecommendCard, DealStructureStage, SiteAnnouncementPanel,
  DiscoveryPanels, SynergyLinkageTab, PortfolioStage, dry-run suggestion
  panel, project backtest/proxy-chain pages, proposal confirm page and site
  regulatory draft.

## Approach

Display-only change: stored data, prompts and editable form inputs keep the
raw marker tokens. Rendered prose passes through the existing helpers from
`lib/localization/prose-ui.ts` (`renderTextMarkers`) and `lib/markers.ts`
(`renderMarkersPlain` for attributes/tooltips). Plain text without markers is
returned unchanged. New tests render the S4 decision tab with marker-bearing
data in ko/en (and prove textareas keep raw tokens), pin the project
overview/charter/S8 part header wiring, and add a static JSX guard that fails
when a rationale/purpose/scope field is rendered without a marker renderer.

## Risks and residuals

| Item | Rationale |
|---|---|
| Truncated previews | `CapabilityJudgementDialog` slices before rendering; uses `renderMarkersPlain` as the reporter recommended. |
| Historical docs/designs | Left with their original wording. |
| Attribute values (title/tooltip) | Rendered as plain localized marker labels via `renderMarkersPlain`; no React element in an attribute. |

## Tests

`tests/unit/s4-decision-marker-render.test.ts` (new): DecisionTab/DecisionHistory
marker chips in ko/en, plain-text unchanged, textarea raw-token retention,
project overview/charter/S8PartHeader wiring, and the raw-interpolation guard.
Existing `tests/unit/decision-tab-marker-render.test.ts` and
`tests/unit/s1-market-marker-render.test.ts` continue to cover the prior
surfaces.
