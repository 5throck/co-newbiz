# ADR-0239: Agent workspace scope model and full-domain `/agents`

**Status**: Proposed (2026-12-21, implemented; automation-engineer verification via Claude Code Sonnet 5.5 effort=medium read-only returned APPROVE; owner-requested merge 2026-12-22)
**Date**: 2026-12-21
**Design of record**: `docs/designs/2026-12-21-agents-full-domain-workspace-design.md`
**Related**: ADR-0128 (runtime PM agent), ADR-0183 (runtime PM gateway catalog / flow console), ADR-0146 (admin role / business content separation), ADR-0040 (MNPI), ADR-0038 (project need-to-know), ADR-0230 (LLM output locale), ADR-0184 (UI i18n catalog)

## Context

`/agents` (ADR-0128) is currently a single S2-focused query screen with an opportunity selector. Users asked for the agent workspace to cover all S1–S12 stages and the full product surface — documentation hub, user guide/wiki, glossary, R&BD strategy, flow console — while ensuring project-scoped content is visible only to members of that project. A planning pass also found three defects in the existing `/api/agents/query` route: `projectId` was copied to the run ledger without validation (G1), promoted opportunities were readable by non-members through the query context (G2), and there was no per-user rate limit (G3).

## Decision

1. **Explicit scope model.** Every agent query resolves one of three scopes before context assembly: `global` (shared knowledge: S1–S12 stage knowledge, library, wiki, glossary, R&BD strategy, flow definitions, roster), `opportunity` (unpromoted opportunities are shared pre-project intelligence; promoted opportunities require visibility of the linked project), `project` (that project only). Providers receive a `ResolvedScope`, never a raw request ID.
2. **Single permission gate.** `lib/agent-context/scope.ts` enforces authentication, `requireBusinessActor` (admin blocked by ADR-0146), `visibleProject` membership/wall_group, MNPI insider checks, and machine-principal MNPI exclusion. Unknown, invisible and MNPI-non-insider contexts all return the same `404 context_not_found`; no 403 or existence oracle is exposed for project scope. Admin is refused earlier by `requireBusinessActor` with `403 role_forbidden` independent of the requested context (ADR-0146), so it reveals nothing about context existence either. Project reads are logged with `logDataAccess`.
3. **Selector and history APIs.** `GET /api/agents/contexts` is the only source of project/opportunity selector options (visible projects only; unpromoted or visible-project opportunities). `GET /api/agents/history` returns the caller's own agent runs and re-checks visibility at read time, hiding revoked/unavailable contexts as `restricted` without ids or names.
4. **Full-domain context providers.** Server-side providers reuse existing projections: `STAGE_META` + localized stage catalogs (S1–S12), library, wiki, glossary, strategy catalog, `PM_CATALOG`/`SPEC_STAGES` flow definitions, and the resolved opportunity/project data. Responses add `citations[]` with deep links; outputs stay `proposalOnly: true` and add no write/approval action.
5. **Abuse protection.** `/api/agents/query` applies a per-user in-memory sliding-window throttle (20 queries / 5 minutes, 200 / day; `429 rate_limited` with `retryAfterSeconds`) and audit targets carry `scope.kind:scopeId:agentKey` without raw query text.
6. **UI.** `/agents` becomes a tabbed workspace (Ask, S1–S12 Stages, Knowledge hub, Flow console, Agent roster, My history) with an explicit scope selector, context and stage selectors, domain filters, citations, and neutral unavailable/rate-limited states; new strings live in `locales/{ko,en,ja}.json`.
7. **No schema change.** Scope resolution reuses `project_member`, `project_classification`, `insider_list`, `audit_log`, `data_access_log`, `llm_call_log` and existing projections; the rate limiter is in-memory consistent with `register-rate-limit.ts`.

## Consequences

- Project content cannot be queried or enumerated through `/agents` by non-members, admins, walled users or MNPI non-insiders.
- The workspace answers questions across S1–S12 and all documentation/strategy/flow surfaces while linking out to existing screens instead of duplicating them.
- Existing `/api/agents/query` clients using `opportunityId`/`projectId` keep working through legacy scope mapping; admin/viewer role behavior on the POST route is unchanged.
- A closed project is not a valid new query context (404 `context_not_found`); history still lists it read-time because the caller was a member when the run happened.
- No migration or new dependency; rollback is a code revert.
