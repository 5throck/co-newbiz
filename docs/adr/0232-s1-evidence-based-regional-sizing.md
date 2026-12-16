---
lang: en
status: Accepted
date: 2026-12-16
---

# ADR-0232: Constrain evidence-based S1 regional sizing to one world anchor

## Context

An analyst may have a coherent published world estimate and separate regional evidence with differing scopes. Averaging the estimates would obscure what each publisher measures and could produce regional totals that disagree with the world forecast.

## Decision

Allow an optional evidence-based regional model through the existing authenticated S1 seed workflow. Save each model as a new sizing version. Exactly one adopted world source supplies the base market amount, world segment shares and forecasts. Retain all considered sources, their dispositions, scope and reasoning in the version snapshot. Supporting evidence registered under ADR-0231 may be linked without changing the active external reference.

Fix region amounts only where source-linked arithmetic supports them. Allocate the remainder proportionally to sourced relative bases and require an explicit residual region. Use same-scope regional endpoint pairs to derive growth priors. Normalize terminal regional estimates within each segment to preserve its world forecast. The resulting regional and cell growth rates are model estimates. Support the publisher's native forecast endpoint with 2030 as the compatibility default. A declared, source-linked sector sample can supply proxy global sector targets where the publisher has not disclosed them.

Preserve source-native geographic figures alongside the model. Record the publisher, geography, market scope, years and original reported rate. Label derived rates and amounts and display competing publisher values as linked conflicts. Display model amounts beside source observations only when the source scope maps to the modeled geography.

## Consequences

Readers can inspect the source ledger and regional calculations for each saved version. The automated sizing and single-source reference workflows retain their own rules under ADR-0217 and ADR-0219. The model rejects incomplete or inconsistent evidence before saving.

[Implementation design](../designs/2026-12-16-s1-sourced-regional-model-design.md)
