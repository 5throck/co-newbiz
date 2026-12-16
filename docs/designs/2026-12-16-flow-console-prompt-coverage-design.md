---
title: "Flow Console prompt coverage — every registry prompt is visible; no-activity prompts get a platform group and a committee group"
status: approved
spec: 2026-12-16-flow-console-prompt-coverage
date: 2026-12-16
last_updated: 2026-12-16
related: docs/adr/0183-runtime-pm-gateway-catalog-and-flow-console.md, docs/designs/2026-10-24-flow-console-screen-design.md, docs/designs/2026-09-15-runtime-pm-agent-orchestration-design.md
---

# Flow Console prompt coverage

- **Requirement (binding, user 2026-12-16)**: every prompt used in the system must be visible in the Flow Console.
- **Principle**: prompts live only in `app/web-next/prompts/prompts.json`, are English-only, and are referenced by key from code.
- **Scope**: `/flows` blueprint tab + `GET /api/flows` + `GET /api/flows/runs`. No DB schema change, no flow.spec change, no new prompt text.
- **Out of scope (separate migration)**: `lib/agent-chains.ts` (4 inline chain steps) and `lib/review/ai-second.ts` (inline reviewer prompt) are not registry prompts yet; this design only makes them visible as documented exceptions in the coverage test.

## 1. Problem

The console attaches a prompt to a stage/activity through `PM_CATALOG` (`activityId`/`stageId`, generated from `prompts.json`). Twelve registry prompts have no activity, so:

1. The blueprint activity table cannot show them (`GET /api/flows` already returns them in the flat `prompts` list, but no screen renders an entry without an activity).
2. The ledger attributes their calls to the `unmapped` bucket (`summary.usageByActivity.unmapped`, `summary.unmappedErrors`) even though the call's `purpose` equals a catalog purpose.

Affected keys: `opportunity.gate_brief`, `project.gate_brief`, `pm.query_classify`, `pm.flow_suggest`, `s10.site_regulatory_draft`, and the committee set `committee.agenda`, `.minutes`, `.minutes_turns`, `.position`, `.turn`, `.consensus` (dynamic agent key).

## 2. Decisions

| # | Decision | Rationale |
|---|---|---|
| D-1 | Group by key, not by new SSOT fields: `committee.*` -> **Committee**; any other prompt with no activity -> **Cross-stage / platform**. One pure helper (`lib/flow-prompt-groups.ts`) is the only place that decides; API, ledger and tests all import it. | No change to `prompts.json` schema or the catalog generator; a new no-activity prompt lands in a group automatically instead of silently disappearing. |
| D-2 | `GET /api/flows` gains `promptGroups: [{id, prompts[]}]` and `prompts[].group` (`activity` / `platform` / `committee`). Each group entry carries `key, agentKey, agentTier, purpose, purposeShared, dryRun{eligible, reason}`. | Additive envelope change only (api-spec + openapi updated). The system prompt body keeps coming from the existing flat `prompts[].system`, so the text viewer works unchanged. |
| D-3 | `agentTier` comes from the agent frontmatter `tier:` via a new `tier` field on the generated agent registry; dynamic entries (`agentKey: null`) have `agentTier: null`. | Tier is already SSOT in `agents/*.md`; the generator just projects it. |
| D-4 | Dry-run eligibility reuses the existing rule (`dryRunnablePromptCheck`): a static agent is eligible, a dynamic agent is excluded with reason `dynamic_agent` (`committee.*`). The UI shows the reason as text, never just a disabled control. | One rule, no second definition. Icon/text, not color alone. |
| D-5 | Usage (call count, last used) is read from the ledger, not duplicated: `GET /api/flows/runs` `summary.byPurpose[purpose]` gains `group` and `lastAt` (additive). The blueprint fetches `window=30d&limit=1` and shows a dash when the ledger cannot be read - never a fabricated zero. | The ledger stays the only usage source. |
| D-6 | Ledger attribution: calls whose `purpose` matches a no-activity catalog prompt are attributed to `usageByActivity["group:platform"|"group:committee"]`, `llmCalls[].promptGroup`, and `summary.errorsByGroup`; they no longer count toward `usageByActivity.unmapped` / `unmappedErrors`. `unmapped` keeps its meaning: a purpose that matches no catalog prompt. `activityId=group:<id>` is accepted as a ledger filter. | Reduces the unmapped bucket to genuinely unknown purposes. |
| D-7 | The two gate briefs share one purpose string. A purpose that spans prompts is flagged `purposeShared` and the row carries a "Shared purpose" chip; the group is still unambiguous because both owners are `platform`. | Honest about the limits of purpose-based attribution; no schema change to log a prompt key. |
| D-8 | Each group row links to the ledger (`/flows?tab=ledger&purpose=<exact purpose>`), the existing `purpose` filter. | Reuses the shipped deep-link contract. |
| D-9 | A coverage test fails when any key in `prompts.json` is neither on a flow.spec activity nor in a prompt group, with an explicit allowlist (reason required, entry pinned so it must be removed when the source migrates) for non-registry prompt sources. | Makes "every prompt visible" a regression gate, not a one-off. |

ADR: not required. No DB schema, auth, or MCP scope change; the API change is additive and follows the ADR-0223 D-18 precedent for `/api/flows/runs`. ADR-0183 stays authoritative for the console.

## 3. Blueprint UI

Below the activity table (and its dynamic-entry footnote), above "Stage outputs", two sections render when non-empty, each a standard data table (ADR-0088 column ratios, keyboard-scroll region, caption):

| Column | Content |
|---|---|
| Prompt | key (code) + purpose + "Shared purpose" chip when applicable + system prompt viewer (`<details>`, same body as activity rows) |
| Agent - tier | agent key + tier chip (High/Medium/Low tier); dynamic prompts show the existing "Dynamic" chip |
| Dry run | "Start dry run" button (static agent) or "Not eligible - dynamic agent" text |
| Calls (30d) | ledger count, right-aligned tabular; dash if the ledger is unavailable |
| Last used | ledger date-time or dash |
| Ledger | link "Open in ledger" filtered by purpose |

The groups are cross-stage, so the stage graph selection and the track filter do not hide them. All strings come from `pages.flows.promptGroups.*` in ko and en. The ledger activity filter lists the two group buckets, and ledger rows from a group show the group label under the purpose.

Acceptance (maps to the DESIGN-CHECKLIST items): icon-free text states (no color-only status), tables with caption and scroll region, buttons labeled, both themes via existing tokens/classes only, no new components or tokens.

## 4. Verification

- `tests/unit/flow-console-prompt-coverage.test.ts`: coverage + allowlist pins + purpose-uniqueness; `PromptGroups` renders in ko and en (rows, tier, dry-run vs reason, usage, ledger link, text viewer, catalog parity).
- `tests/unit/flows-api.test.ts`: HTTP payload coverage (`promptGroups`, `group`), ledger attribution (`group:*` buckets, `errorsByGroup`, `unmappedErrors` unchanged for groups, `activityId=group:*` filter).
- Existing suites: flows console view, dry-run, pm-catalog.

## 5. Limits

- Attribution is by `purpose` string (the call sites default `purpose` to the catalog purpose and never override it). The two gate briefs cannot be separated in the ledger without logging a prompt key; they are flagged, not split.
- Call counts exclude dry runs (ledger default) and cover the last 30 days.
- Prompt sources outside the registry (`agent-chains.ts`, `review/ai-second.ts`) are invisible until their separate migration; the coverage test names them.
