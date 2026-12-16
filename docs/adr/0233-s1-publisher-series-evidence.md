---
lang: en
status: Proposed
date: 2026-12-16
---

# ADR-0233: Acquire and review S1 evidence by publisher edition

## Context

S1 search diagnostics show candidate URLs and quote evidence. The source registry classifies publisher domains. Some important country and industry tables are discoverable only through linked publisher pages. The S1 v20 report can display source and model figures but relies on manual acquisition.

## Proposed decision

Add bounded discovery of same-edition publisher pages to the existing S1 acquisition. Preserve source-native table observations, calculation operands and formula, hierarchical scope, conflicts and coverage in version-linked evidence. Prefer comparable evidence from the adopted report edition. Report gaps or obtain human approval of a documented modeling fallback before publishing. Discovery does not change the active reference or existing S1 versions.

Reuse source policy and a shared REST contract for web and MCP. Distinguish analyst research from human acceptance and publication. Begin with a read-only MarketsandMarkets TC8139 pilot. Expand after the pilot verifies coverage, permissions and version isolation.

## Consequences

A reviewer can determine which sources were found, which remained inaccessible, how an amount was calculated and where a model was used. Publisher adapters require bounded fetch and maintenance controls. Storage and access details remain open until design review.

See the [implementation plan](../designs/2026-12-16-s1-publisher-series-evidence-design.md), [ADR-0232](0232-s1-evidence-based-regional-sizing.md) and [ADR-0231](0231-s1-supporting-market-sources.md).
