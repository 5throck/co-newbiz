---
title: Evidence-based regional sizing model for S1
status: implemented
date: 2026-12-16
---

# Evidence-based regional sizing model for S1

Add an optional research model input to the existing S1 seed API and MCP tool. Designate a prior global analysis version for qualitative context. Save the result as a new S1 version using the existing seed validation and write workflow. Keep the standard seed body and automated sizing pipeline available.

Require one adopted world anchor source with its own segment shares and forecasts. Record each considered source with its disposition, source link, stated estimate when available, decision rationale and optional link to a registered supporting source. Validate supporting source ownership. The version snapshot contains the entire ledger and exposes it in the report and MCP detail response. Comparisons and exclusions are visible even if they supply no compatible world estimate.

The model accepts fixed regional base amounts documented by source-linked additions and subtractions. Allocate the remaining world anchor proportionally to sourced regional bases, including any explicitly documented residual. Calculate annual regional growth priors from paired endpoints with matching scope. Model baseline regional segment cells using the published world mix when regional evidence is absent. Accept optional 2026 segment-share priors tied to named source decisions. Identify reported and calculated priors. Assign the unreported part of each regional mix proportionally to the remaining global mix. When priors are present, balance rows to their regional amounts and columns to the worldwide sector amounts by alternating proportional scaling. Treat priors as inputs to the model and fail if the matrix cannot converge. Show the prior, its provenance and the balanced share in the S1 allocation report. Scale terminal projections within each segment so their sum matches the adopted world segment forecast. Derive cell CAGR from its base and normalized endpoint. Mark model estimates and the scope limits in the saved report.

Record optional source-native geographic observations with a source decision, geography, original market scope, base and forecast years, monetary values and reported CAGR where available. Mark geographic calculations and describe their inputs. Show these figures in the S1 allocation report with both reported and endpoint-implied growth. Preserve competing figures as separate observations with a shared conflict group. Capture the reported CAGR period when available. Link an observation to a model region only when the scopes are demonstrably comparable. Observations are evidence, independent of the modeled allocation calculation. Do not infer publisher-reported values from older versions' model terms.

Normalize to the adopted forecast's native endpoint when provided, while keeping 2030 as the compatibility default. A source-linked sample may provide a proxy for missing world sector distributions. Record the selected sample and extrapolation rationale separately from the published world anchor. The forecast calculation preserves the proxy-derived world sector targets at the chosen endpoint.

Reject incomplete links, mismatched shares, invalid endpoint terms, negative remaining market, missing residual coverage and incompatible base geography before writing. Verify numerical conservation and legacy read behavior.

See [ADR-0232](../adr/0232-s1-evidence-based-regional-sizing.md) and [ADR-0231](../adr/0231-s1-supporting-market-sources.md).
