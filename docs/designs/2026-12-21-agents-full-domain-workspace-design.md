# `/agents` full-domain agent workspace — design

- **Status**: implemented (2026-12-21; planned with Claude Code Opus 5.5 effort=low; automation-engineer verification via Claude Code Sonnet 5.5 effort=medium read-only returned APPROVE on re-verification)
- **Spec id**: `2026-12-21-agents-full-domain-workspace-design`
- **Related**: ADR-0128 (runtime PM agent), ADR-0183 (runtime PM gateway catalog / flow console), ADR-0239 (agent workspace scope model), ADR-0146 (admin / business separation), ADR-0040 (MNPI), ADR-0038 (need-to-know), ADR-0230 (output locale)

## 1. Problem

`/agents` is currently an S2-focused runtime agent query screen: a query box, an opportunity selector loaded from `/api/opportunities`, a roster table and a chain steps table. The user wants it to cover all of S1–S12 and the whole product surface — S1–S12 stage knowledge, documentation hub, user guide/wiki, glossary, R&BD strategy, flow console — while keeping project-scoped content visible only to members of that project.

The existing route also had three gaps identified in the planning pass:

- **G1**: `projectId` from the request body was never validated before being written to `llm_call_log.context_id`.
- **G2**: opportunity visibility was not checked; promoted opportunities (with `project_id` set) could be fed to the LLM by a non-member.
- **G3**: no per-user rate limit on `/api/agents/query`.

## 2. Scope model (ADR-0239)

| Scope | Data allowed | Gate |
|---|---|---|
| `global` | stage knowledge, library, wiki, glossary, R&BD strategy, flow definitions, roster | authenticated business actor (viewer may read; admin blocked by ADR-0146) |
| `opportunity` | unpromoted opportunity is shared pre-project intelligence; promoted opportunity requires visibility of its project | `visibleProject` + MNPI insider check when promoted |
| `project` | that project only (current stage, gate status, open conditions/waivers, stage focus) | active `project_member`, `wall_group`, MNPI insider check, admin blocked |

Rules enforced in `lib/agent-context/scope.ts`:

1. Every request resolves a `ResolvedScope` before any provider runs; providers receive the scope, never a raw ID.
2. Unknown, invisible and MNPI-non-insider contexts all return the same `404 context_not_found` (no existence oracle, no 403 for those cases). Admin is refused earlier by `requireBusinessActor` with `403 role_forbidden` independent of the requested context (ADR-0146), so it also reveals nothing about context existence.
3. `llm_call_log.context_id` is populated only from a resolved scope; global scope carries no project context id.
4. Project reads are logged with `logDataAccess`.
5. `GET /api/agents/contexts` is the only source of selector options; projects come from `listVisibleProjectsFor` with MNPI non-insider filtering, and opportunities are unpromoted or promoted to a visible project.
6. `GET /api/agents/history` returns only the caller's own audit rows and re-checks project/opportunity visibility at read time; hidden entries become `restricted` with no id or name.
7. Audit targets no longer contain raw query text (`scope.kind:scopeId:agentKey`).
8. Per-user in-memory sliding-window throttle: 20 queries / 5 minutes and 200 / day, returning `429 rate_limited` with `retryAfterSeconds`.
9. All responses remain `proposalOnly: true`; no write/approval action is added.

## 3. API

- `GET /api/agents/contexts` — `{ role, canQuery, global: { stages, knowledge }, opportunities, projects }`.
- `POST /api/agents/query` — accepts additive `scope: { kind: "global" | "opportunity" | "project", ... }`, optional `stageId`, optional `domains[]`; legacy `opportunityId` / `projectId` fields map into `scope`. Response adds `citations[]` and `scopeEcho`.
- `GET /api/agents/history?limit=50` — caller's own agent queries/chains with visibility re-check.
- `GET /api/agents/registry` — unchanged.

## 4. Context providers

`lib/agent-context/providers.ts` reuses existing projections/helpers: `STAGE_META` + localized stage catalog for S1–S12, `listLibrary`/`getLibraryDoc`, `listWikiPages`/`resolveWikiPage`, `loadGlossary`/`findTerm`, `pages.strategy.*` catalogs, `PM_CATALOG`/`SPEC_STAGES` for flows, and the scope-resolved opportunity/project data. Each provider returns context lines plus citations with deep links (`/library?doc=`, `/wiki/...`, `/glossary?term=`, `/strategy`, `/flows?tab=blueprint`, stage screens, `/opportunities/...`, `/projects/...`). No embeddings or external calls in v1.

## 5. UI (`/agents`)

Tabs: Ask (default), S1–S12 Stages, Knowledge hub, Flow console, Agent roster, My history. Ask has an explicit scope selector (Global / Opportunity / Project), context select fed by `/api/agents/contexts`, stage focus S1–S12, domain checkboxes, query textarea, one primary action, result provenance, chain steps table and a citations list. Unauthorized/unavailable contexts show a neutral message and refresh the context list; 429 shows the retry seconds. All new strings are in `locales/{ko,en,ja}.json` under `pages.agents.*`.

## 6. Verification

- `tests/unit/agents-workspace.test.ts`: permission matrix (member / non-member / MNPI non-insider / admin / unknown / promoted opportunity), contexts filtering, history re-check, audit target no query text, global scope has no context_id, rate-limit function, knowledge citations.
- Existing `agent-chains-route.test.ts`, `admin-business-write-guard.test.ts`, i18n/audit/typecheck suites remain green.
- No schema migration; no new dependency.

## 7. Phases (implemented in this change set)

- P0: this design + ADR-0239.
- P1: scope resolver, request contract, rate limit, query route security fix.
- P2: `/api/agents/contexts`.
- P3: global knowledge providers + citations + router domain rules.
- P4: `/agents` workspace UI + ko/en/ja catalogs.
- P5: project-scoped provider + history route with read-time re-check.
- P6: docs (ADR/design, API spec/OpenAPI if required, context/CHANGELOG via sync).
