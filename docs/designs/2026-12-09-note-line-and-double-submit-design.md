---
lang: en
date: 2026-12-09
status: approved
owner: platform-lead (design), frontend-engineer (implementation), pm (dispatch)
related: docs/design-system/design-guide.md, docs/design-system/design-tokens.md, docs/design-system/design-accessibility.md, docs/designs/2026-12-08-wacc-confirm-feedback-design.md, docs/designs/2026-12-09-primary-button-class-cleanup-design.md, ADR-0119, ADR-0121, ADR-0184
spec: 2026-12-09-note-line-and-double-submit-design
---

# Design — Replace `.note-line` and Guard Two Forms Against Double Submit

> **Approval**: Decisions D1, D8, D9, D10 and D11 approved by the user on 2026-12-09. Implementation in progress; status stays `approved` until merge.

## Problem

This design picks up the two follow-ups recorded in `2026-12-09-primary-button-class-cleanup-design.md` (merged as PR #1062):

- **(A)** The class `note-line` is used on three `<p>` elements, but no CSS rule defines it. The notes render at body size in the full foreground colour, not as the muted caption notes their neighbours use.
- **(B)** "Register link" on the proxy-chain page and "Save gap analysis" in the target costing panel send a POST without any pending guard. A double click, or a held Enter key, can send the same write twice. Neither route is idempotent (see "Server-side duplicate risk").

All evidence below was verified at `3c6c2a48`.

### (A) Evidence

| # | File:line | Text key | Context |
|---|---|---|---|
| N1 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:194` | `auditNote` | Last child of section ①, after the rationale `<label class="grid gap-1 mt-2 …">` |
| N2 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:257` | `statsNote` | Inside the link form `div.sizing-new-form.grid.gap-2`, right after the "Register link" button wrapper |
| N3 | `app/web-next/components/wacc/WaccPanel.tsx:1518` | `referenceValuesAreProposalsAfter` | Last child of the reference-values section, after a `flex gap-2 mt-2` button row |

Checks:

- `app/web-next/app/styles.css` is the only stylesheet. It has no `.note-line` selector, and `git log -S"note-line"` shows the class has never been defined since it was introduced (`107d9401`, `1b86e77e`).
- `note-line` is not a Tailwind v4 utility (checked with the Tailwind compiler; see the sweep method below).
- Tailwind preflight sets `p { margin: 0 }`, so today the three notes have no margin, body font size and the inherited `--fg` colour.

### (A) Sweep for other undefined literal classes

Design-lint rule 8 (`scripts/co-newbiz/design-lint.ts`, `@version 1.6.0`) checks only class tokens with `btn` or `button` in the name. To find what it misses, every whitespace-separated token in every static `className="…"` literal under `app/web-next/{app,components,lib}/**/*.tsx` was checked against two sources. The first was the class selectors defined in `styles.css`. The second was the Tailwind v4 compiler (`compile('@import "tailwindcss"').build([token])` from `@tailwindcss/node`, which emits CSS only for a valid utility). The sweep script was a throwaway scratch file and is not committed. Tokens that are fragments of arbitrary values containing spaces (for example `var(--accent))]`) are artefacts of splitting on whitespace, so they were dropped.

Undefined tokens found (count of uses, first use):

| Token | Uses | First use | Likely intent (not triaged) |
|---|---:|---|---|
| `note` | 61 | `app/portfolio-view/page.tsx:111` | Muted note. Same defect family as `note-line` |
| `num` | 56 | `app/projects/[id]/proxy-chain/page.tsx:207` | Numeric table cell. The design guide's class is `.col-num` (`design-guide.md:134`), so these cells are probably **not right-aligned** |
| `market-page` | 8 | `app/projects/[id]/proxy-chain/page.tsx:135` | Page wrapper or hook |
| `admin-console-page` | 6 | `app/admin/page.tsx:47` | Page wrapper or hook |
| `pre-wrap` | 5 | `app/proposals/[id]/confirm/page.tsx:301` | Probably meant Tailwind `whitespace-pre-wrap` |
| `chip`, `gray` | 4 each | `app/projects/[id]/agent-runs/page.tsx:55` | Status chip. The defined family is `status-chip status-*` |
| `grid2e` | 3 | `app/projects/[id]/comp-parity/page.tsx:116` | Two-column grid |
| `mono` | 3 | `app/companies/[companyId]/page.tsx:282` | Probably meant `font-mono` or `mono-num` |
| `invest-item-error` | 3 | `components/stages/GreenfieldStage.tsx:2446` | Error text |
| `stage-step-name`, `raw-key-details` | 2 each | `components/StageFrame.tsx:660`, `components/stages/BusinessCaseStage.tsx:1955` | Component part |
| `callout-warn`, `form-grid`, `report-preview`, `prose-lite`, `chip-row`, `deal-overview-flow`, `deal-overview-facts`, `ic`, `benchmark-card-meta`, `dry-run-detail`, `dry-run-suggestion`, `review-count-flag`, `review-count-state`, `tab-nav-item`, `cap-s3`, `sizing-version-bar`, `sizing-report`, `diagram-flow`, `opp-funnel-table`, `grid-1`, `procedure-viewer`, `procedure-layers`, `procedure-step-body`, `procedure-thresholds`, `threshold-row`, `staging-list`, `glossary-lint-queue`, `glossary-form`, `committee-minutes-view`, `stage-stepper-compact-label`, `raw-key-list`, `data-tab`, `stale-badge`, `fresh-badge`, `inbox-age` | 1 each | various | Mixed: some are style intents that silently render unstyled, some are probably test or semantic hooks |

This design **only fixes `note-line`**. The rest are listed so PM can open a separate triage (see Follow-ups). `num` (56 uses, possible alignment defect on figures) and `note` (61 uses, same defect as this one) are the two with real visual impact.

### (B) Evidence

| # | File:line | Handler | Current behaviour |
|---|---|---|---|
| F1 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:256` (button), `:97-119` (`createLink`) | `onClick={() => void createLink()}` on a `Button type="button"` inside a `<div>` (not a `<form>`) | No `disabled`, no pending label, no guard. Validation error, success and server error all go to the page-level `message` (`:139`). That message has no role and uses the `--accent` colour for errors too, and it sits at the top of the page, off-screen when the link form is open on a 375px screen. |
| F2 | `app/web-next/components/business-case/TargetCostingPanel.tsx:235` (button), `:118-144` (`submit`), `:196` (`<form onSubmit>`) | `type="submit"` in a real `<form>`, so a click and an Enter press in any text input both submit | No `disabled`, no pending label, no guard. Success goes to a role-less `message` (`:149`), errors go to a `role="alert"` at the top of the panel (`:148`), both above the first section and away from the button. |

The reference pattern is PR #1061 (`app/web-next/components/wacc/WaccPanel.tsx`, design `2026-12-08-wacc-confirm-feedback-design.md`). It uses a `submittingRef` ref guard, a `pending` state, a `common.saving` label, `disabled` while pending, an always-mounted `role="status"` region plus a `role="alert"` error next to the button, `aria-describedby` from the button to the feedback, and focus restoration after the request settles.

`Button` (`app/web-next/components/ui.tsx:50-71`) has no `pending` prop. It spreads every `ButtonHTMLAttributes`, so `disabled`, `id` and `aria-*` pass through, and the `.btn-primary:disabled` style (`styles.css`, opacity 0.5, `not-allowed`) already exists.

### Server-side duplicate risk (no API change in this design)

- `POST /api/projects/[id]/value-chain-links` (`app/web-next/app/api/projects/[id]/value-chain-links/route.ts:21-71`) calls `createValueChainLink` (`db/repositories/value-chain-link.repository.ts:91-115`). That function inserts a new ULID row every time and writes one `audit_log` entry. `value_chain_link` has only `idx_value_chain_link_project` (no unique key on project, from, to and direction). **A duplicate POST creates a second, identical judged link.** That link shows up twice in the table, and may be counted twice by calibration (not verified, see Review notes).
- `POST /api/projects/[id]/target-costing` (`route.ts:25-84`) calls `recordTargetCostAnalysis`, which inserts a new `target_costing_analysis` row (ULID). The GET reads the latest row, so a duplicate leaves the displayed result correct, but the history gets an identical extra row.

Neither route is idempotent. The client guard in this design removes the common cause (double click, held Enter, rapid re-press). It cannot stop two tabs or a retried network request. A server-side idempotency key or a unique constraint is a DB/API change that needs an ADR, so it is recorded as a follow-up rather than done here.

## Scope

### In scope

1. **N1–N3**: replace `className="note-line"` with existing Tailwind token utilities that match neighbouring notes (Decision D1).
2. **F1, F2**: a ref guard, a pending state, a pending label, `disabled` while pending, and local feedback (alert or status) next to the button (Decisions D2–D7).
3. **A small pure helper** `app/web-next/lib/submit-guard.ts` with unit tests (Decision D8; needs approval).

### Out of scope

- `styles.css`, `components/ui.tsx`, design-lint, `db/**`, `app/web-next/app/api/**`, and the locale files. No i18n key is added or removed.
- `WaccPanel.tsx` keeps its own inline guard. Moving it to the new helper is a follow-up, so that a merged and reviewed screen is not touched for refactor value alone. The single exception is the N3 class swap on one `<p>` (`:1518`).
- The other undefined classes from the sweep, the server-side idempotency, and the other handlers on the same screens (`bind`, `retire`, `fetchDraft`). `runCalibrate` already has a state guard.

## Decisions

### D1 — `.note-line`: replace with existing token utilities, do not add a CSS rule (recommended)

| # | New `className` | Why this margin |
|---|---|---|
| N1 | `mt-2 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]` | It follows a block inside a non-grid section, and the label above it uses `mt-2` |
| N2 | `text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]` | The parent is `grid gap-2`, so the grid gap already spaces it. This matches the identical note under the submit button at `TargetCostingPanel.tsx:236` |
| N3 | `mt-2 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]` | It follows a `flex … mt-2` button row in a plain section |

Reasons:

- **Established pattern.** `text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]` (with or without a margin utility) is the most-used note pattern in the app. For example, the `… mb-2` form has 98 uses, the bare form 49 and the `mt-1`/`mt-2` forms 23 and 17. It is what the design guide's "Sub-label / meta" row requires: `--fs-caption` as the floor and `--muted-fg` (`design-guide.md:85`).
- **Precedent for removing note classes.** `.helper-note` was removed on 2026-08-26 and converted to the same inline utility (`styles.css:1223-1224`). Adding `.note-line` back would reverse that decision for a three-use class.
- **Tokens only.** Both values are semantic tokens from `styles.css`. There is no hex value or new token, so `design:lint` and token-usage stay clean.
- **ADR-0121 (one shared primitive).** A new `.note-line` rule would be a second name for an existing pattern, the same reason `.primary-button` was not aliased in PR #1062.

Rejected alternative: add `.note-line { font-size: var(--fs-caption); color: var(--muted-fg); margin-top: …; }`. It is one line of CSS and would also "fix" any future misuse, but it legitimises an ad-hoc class, has to pick one margin for three contexts, and goes against the `.helper-note` removal. If the user prefers a named class (for example to fix the 61 `note` uses later in one place), that is a wider design-system decision for `design-system-agent` (D9). It should not be made inside this change.

Visible effect: the three notes become smaller and muted, like their neighbours. This is the intended rendering.

### D2 — Ref guard plus pending state, not state-only (recommended)

A `pending` state alone is not enough. React applies the `disabled` attribute only after a re-render, and two click or keydown events can be dispatched before that commit. On a fast double click, both handlers read the stale `pending === false`. A `useRef<boolean>` is read and written synchronously, so the second call returns immediately. The state still drives the label, `disabled` and the status text. This is exactly the WaccPanel split (`submittingRef` plus `pending`).

Order inside each handler, mirroring `submitCapm` at `WaccPanel.tsx:1156-1210`:

1. `if (guard.current) return;` (F2 calls `e.preventDefault()` first.)
2. Run synchronous client validation. F1 has `errLinkIdsRequired`. On failure, report an error next to the button and return **without** taking the guard. F2 has no client validation; the server validates.
3. Take the guard, set `pending`, then `await api.post(…)`.
4. On success, report success. F1 also resets the form fields as today. Then call `load()`.
5. On error, report the error.
6. In `finally`, release the guard and clear `pending`.

### D3 — Pending label: reuse existing keys

| Form | Idle label (unchanged) | Pending label | Polite status text |
|---|---|---|---|
| F1 | `pages.projects.proxyChain.createLinkCta` (en "Register link") | `common.registering` (en "Registering...") | `common.registering` |
| F2 | `stages.s8.targetCostingPanel.saveGapAnalysis` | `common.saving` (en "Saving...") | `common.savingPolite` (en "Saving.") |

All four keys already exist in both `locales/en.json` and `locales/ko.json`. F1 uses `registering` rather than `saving` because the CTA verb is "register" in both locales. There is no `registeringPolite` key. Rather than add one, the status region reuses the visible label. F2 follows WaccPanel exactly. `bun run lint:i18n` must show no key churn.

### D4 — `disabled` while pending; no `aria-busy` (recommended)

- The button gets `disabled={pending}`. This blocks a second pointer press and, for F2, also blocks implicit submission. Under the HTML form rules, Enter in a text field does nothing while the form's default button is disabled. The ref covers the window before React commits.
- `aria-busy` is **not** added. WaccPanel does not use it on its confirm buttons. `aria-busy` is meant for a region whose content is updating, and screen readers announce it inconsistently on a button. The busy state is already conveyed three ways: the native `disabled` attribute (announced as unavailable), the visible label change, and the polite status text.
- **Focus restoration.** Some browsers move focus to `body` when a focused control becomes disabled. When the request settles, if `document.activeElement === document.body`, focus returns to the button with `preventScroll: true`. This is the `WaccPanel.tsx:1134-1144` effect. The buttons get stable ids: `proxy-link-create` (F1) and `target-costing-save` (F2).
- **No `scrollIntoView`.** WaccPanel scrolls its feedback into view. Here the feedback renders directly under the button the user has just activated, so it is already in view. Skipping the scroll keeps the change smaller.

### D5 — Feedback next to the button, with the top-of-page message de-duplicated

Each form gets local feedback state `{ kind: "error" | "success"; text: string; seq: number } | null`. A `seqRef` increments on every report, and `seq` is the React key of the message, so a repeated identical error re-mounts and is announced again. This is the `nextFeedback` rule from `lib/wacc-confirm-feedback.ts`; that module is typed to the WACC forms and is not reused.

Markup, placed directly after the button (F1: inside the existing wrapper `<div>`, so that wrapper becomes `grid gap-1 justify-items-start`; F2: directly after the button inside the form grid):

- An always-mounted `<div id="…-feedback" role="status" aria-live="polite" aria-atomic="true">`. While pending it holds the polite text (D3) in `sr-only`. After a success it holds a visible `✓ text` in `--green-fg`, `--fs-caption`.
- A conditional `<p key={seq} role="alert">✕ text</p>` in `--red-fg`, `--fs-caption`, shown when `kind === "error"` and not pending.
- The button gets `aria-describedby` pointing to the feedback container id (`proxy-link-create-feedback`, `target-costing-save-feedback`).

De-duplication (same decision as the WACC design, to avoid two alerts for one event):

- F1: `createLink` stops writing the page-level `message`. It clears `message` on entry, so that a stale search or bind message from earlier does not stay next to a new result. The other handlers keep using `message` unchanged. The link-form toggle also clears the link feedback, so reopening the form does not show an old result.
- F2: `submit` stops writing the top `message` and `error`. It still clears them on entry, as today. `fetchDraft` and `useProposal` keep using the top slots unchanged.

The feedback markup is written inline in each file (about 12 lines each) and not as a new shared component. A shared `SubmitFeedback` would be a third copy of the WACC component with a generalised API. It becomes worth extracting when a fourth call site appears (Follow-ups).

### D6 — Enter key coverage

- **F2**: covered. `<form onSubmit={submit}>` submits on Enter from any text input, and a held Enter fires repeated submit events. The ref guard (D2) drops all repeats after the first. Once `disabled` commits, implicit submission stops (D4).
- **F1**: the link form is a `<div>`, so Enter in a text input does nothing today, and there is no implicit submission to guard. Enter or Space on the focused button fires `click`, and a held key auto-repeats it. The ref guard drops the repeats. Converting the `<div>` to a `<form>` would **add** Enter-to-submit from the inputs, which is a behaviour change. It is not done here (D10 records it as a user choice).

### D7 — Error path

On any error (client validation, an API envelope error, or a network failure):

- the guard is released in `finally` (server and network errors) or never taken (validation), so the next press works;
- `pending` is cleared, so the button is enabled again with its idle label;
- the error renders next to the button as `role="alert"` with `✕` and the `--red-fg` text, using the server message if present or the existing fallback key (`linkCreateFailed` for F1, `failedToSaveTheTarget` for F2);
- F1 keeps the entered field values on error, so nothing typed is lost. They are reset only on success, as today. F2 never resets its fields, also as today.

### D8 — A pure helper plus unit tests, not a component test (recommended; needs approval)

The project's unit test setup renders only static markup (`renderToStaticMarkup`, for example `tests/unit/wacc-confirm-feedback.test.ts:18-30`). It cannot click, so it cannot prove "a second activation sends no second POST". That property is the point of this change, and with inline code it would be verified only by hand in the browser.

Proposal: `app/web-next/lib/submit-guard.ts`, about 15 lines, with no React import.

```ts
export interface SubmitGuard { current: boolean }
/** Runs `fn` only when no run is in flight. Returns false when skipped. Always releases, then rethrows fn's error. */
export async function runExclusive(guard: SubmitGuard, fn: () => Promise<void>): Promise<boolean>
```

A `useRef(false)` object satisfies `SubmitGuard`, so the components call `runExclusive(submittingRef, async () => { … })` around steps 3–6 of D2. Tests in `tests/unit/submit-guard.test.ts`:

- (a) two calls started back to back while the first is unresolved: `fn` runs once, and the second call returns `false`;
- (b) after the first call settles, a third call runs;
- (c) `fn` rejects: the guard is released (`guard.current === false`), the rejection propagates, and the next call runs;
- (d) `fn` throws synchronously: the same as (c).

Alternative (if D8 is declined): copy the WaccPanel inline pattern (`if (ref.current) return; ref.current = true; try {…} finally { ref.current = false }`) into both handlers, with no new file. Verification then relies on the browser network check only.

A component-level render test was considered and rejected. A static render only shows the idle state. Mounting `ProxyChainPage` needs `useParams`, auth and API mocks, which would make the test larger than the change.

### D9 — No named note class in this change (recommended)

A named class for muted notes (for example to absorb the 61 undefined `note` uses in one place) is a design-system decision for `design-system-agent`. It belongs in the undefined-class triage (Follow-up 1). If it is approved later, N1–N3 can move to it in the same sweep.

### D10 — Keep the F1 link form a `<div>` (recommended)

Converting it to a `<form onSubmit>` would add Enter-to-submit from six text inputs and the radio group, a new behaviour with its own risk of accidental submissions while the user is still filling in fields. This change keeps F1's keyboard behaviour as it is (D6).

### D11 — Ride-along fix for the `useProposal` hook call (recommended: include)

This is the one-line deletion described in Follow-up 5. It is in a file already being edited, carries no design risk, and fixes a probable dead "Use this price" button. If it is declined, it stays a follow-up for `frontend-engineer`. Including it adds preview step 12: after a price draft returns, click "Use this price". The market price field fills in, and the top status shows the "filled in price" message.

## Accessibility

This is the workspace ADR-0065 Accessibility section, cited from `docs/governance/agents/execution-plan-templates.md` §5.1. The project's own `docs/adr/0065` is a different ADR.

- **Target level**: WCAG 2.1 AA. The affected interactions are reading three notes (N1–N3), and activating "Register link" (F1) and "Save gap analysis" (F2) by pointer and by keyboard.
- **Contrast (1.4.3)**: N1–N3 move to `--muted-fg` on the section surface at `--fs-caption` (13px). This is the same pair as the 200+ existing caption notes, which is the AA-tuned meta pair in the design guide. No new colour is introduced. The feedback uses the existing `--green-fg` and `--red-fg` text tokens, which are already used for the same purpose in WaccPanel and at `TargetCostingPanel.tsx:148-149`.
- **Status messages (4.1.3)**: success and pending go through an always-mounted `role="status"` (`aria-live="polite"`, `aria-atomic="true"`). A live region inserted together with its content is announced unreliably, which is why it stays mounted. Errors are `role="alert"`, keyed by `seq` so that a repeated identical error is announced again.
- **Error identification (3.3.1)**: errors appear as text next to the control that caused them and are referenced by the button's `aria-describedby`.
- **Not colour-only (1.4.1; Onyx P5)**: `✓` or `✕` plus text plus a token colour. The pending state is a label change plus the native `disabled`.
- **Focus (2.4.3, 2.4.7, 3.2.2)**: focus is not moved on submit. It stays on the button, which is restored if the browser dropped focus to `body` while the button was disabled (D4). The global `:focus-visible` outline (`styles.css` `@layer base`) applies to both buttons unchanged.
- **Keyboard (2.1.1)**: both are native buttons. F2 keeps Enter-to-submit from text inputs, and F1 keeps its current keyboard behaviour (D6).
- **Name and role (4.1.2)**: unchanged native `<button>` with a visible text label. While pending, the accessible name becomes the pending label, which is intended.
- **Verification method**: (1) `tests/unit/submit-guard.test.ts` (D8); (2) `bun run design:lint` and `bun run lint:i18n`; (3) the Preview Verification steps below, including an accessibility-tree snapshot of each button and its feedback (role `button`, `disabled` while pending, `aria-describedby` resolving to the feedback node, `role=status` or `role=alert` children); (4) an axe-core pass over the proxy-chain, target costing and WACC screens using the `accessibility-audit` skill rules, with zero new violations attributable to the touched nodes.

## Preview Verification

Workspace ADR-0070 (Preview Verification note): a UI change is not done until it has been seen rendered. The project's own `docs/adr/0070` (MCP enforcement point) is a different ADR.

- **Path**: the dev server on port 7748 (never the production port 7749), driven with the Playwright browser tools (`mcp__plugin_playwright_playwright__browser_*`), or the openchrome tools if Playwright is unavailable. Log in as a **non-viewer project member**, because F1 renders only when `canAct` and both POSTs reject the viewer role. Writes go to the dev DB only; the PR notes the test project id.
- **Breakpoints**: desktop 1280×800 and mobile 375×812. Run every step at both.

Steps:

1. **N1, N2 — `/projects/{id}/proxy-chain`.** The audit note at the end of section ① renders in caption size and muted colour, with a small gap above it. Open the link form ("open" toggle). The stats note under "Register link" matches the caption style, and the 375px layout does not overflow.
2. **N3 — `/projects/{id}/wacc`** with reference values loaded. The note under the apply/refresh button row renders in caption size and muted colour.
3. **F1 rapid double click.** Open `browser_network_requests` capture. Fill valid `from` and `to` industry ids, then double-click "Register link" as fast as the tool allows (two `browser_click` calls back to back, or a `browser_run_code_unsafe` that dispatches two `click()` calls in the same task). Expected: exactly **one** `POST …/value-chain-links`. The button shows "Registering...", dimmed, while in flight. Then "✓ Link registered." appears directly under the button, the fields reset, and the table shows one new row.
4. **F1 validation error.** Clear `to`, then click. Expected: a `✕` alert under the button, no POST, and the button enabled. Click again: the alert re-mounts and is announced again (a new `seq` key in the DOM).
5. **F1 server error.** Enter a non-existent industry id. Expected: one POST (400), the server message under the button as `role=alert`, the fields kept, the button enabled, and a further click sends a new POST.
6. **F1 keyboard.** Tab to "Register link": a visible `--accent` focus ring. Press Enter: one POST. Press and hold Enter for about one second: still one POST per settled request, with no burst. After it settles, `document.activeElement` is the button.
7. **F2 rapid double click — `/projects/{id}/business-case?tab=target-costing`.** Fill the market price, margin and estimated unit cost. Double-click "Save gap analysis". Expected: exactly **one** `POST …/target-costing`, the label "Saving..." while disabled, then "✓ Saved gap …" under the button. The latest-analysis table updates once.
8. **F2 Enter submit.** Focus the estimated unit cost input and press Enter: one POST. Press Enter twice quickly: still one POST. Hold Enter: one POST per settled request.
9. **F2 error.** Enter a non-numeric market price (for example `abc`). Expected: one POST (400), a `✕` alert under the button, the button enabled, and the top-of-panel alert **not** showing the same text.
10. **Keyboard focus ring.** On both screens, Tab to each touched button. The `--accent` outline is visible against the `--primary` fill and not clipped by the parent. It does not appear on mouse click.
11. **Accessibility tree.** `browser_snapshot` while pending (via a throttled network, or a capture taken immediately after the click) and after it settles. The button shows `disabled` while pending. Its description resolves to the feedback node, which has the `status` or `alert` role.

Evidence for the PR body: screenshots of N1/N2 (proxy-chain) and N3 (WACC) at both breakpoints, the F1 and F2 success and error states at both breakpoints, the network-capture excerpts showing one POST for steps 3, 6, 7 and 8, an accessibility-tree excerpt, and the `design:lint` and `lint:i18n` outputs.

## Human-decision boundary

No decision surface is touched. Registering a judged link and saving a gap analysis stay person-initiated writes. Nothing auto-submits, auto-retries or pre-confirms. The guard only drops a duplicate of the person's own activation. No copy changes, and no approval or PASS wording is introduced.

## Acceptance criteria

1. `grep -rn "note-line" app/web-next` returns nothing. N1–N3 use the D1 class strings. `styles.css` is unchanged.
2. F1 and F2: a rapid double click, a held Enter or a repeated Enter sends exactly one POST per settled request (network capture, steps 3, 6, 7 and 8).
3. While a request is in flight, the button is `disabled` and shows `common.registering` (F1) or `common.saving` (F2). After it settles, the idle label returns.
4. After a client validation error, a server error or a network failure, the guard is released, the button is enabled, and the error shows directly under the button as `role="alert"` with `✕`. The same text does not also appear at the top of the page or panel.
5. Success shows under the button inside an always-mounted `role="status"` region. The button's `aria-describedby` resolves to the feedback container.
6. F2 keeps `type="submit"` and `justify-self-start`. F1 keeps `type="button"` and its non-form `<div>` (unless D10 is approved otherwise).
7. With D8 approved, `tests/unit/submit-guard.test.ts` cases (a)–(d) pass.
8. `bun run design:lint`, `bun run lint:i18n`, `bun run typecheck:web` and `bun run test` pass. `locales/**` is byte-for-byte unchanged.
9. `git diff --stat` touches only the three UI files, plus `lib/submit-guard.ts` and its test if D8 is approved, plus the `/sync` pipeline files. It touches none of `db/**`, `app/web-next/app/api/**`, `components/ui.tsx`, `styles.css`, `scripts/**` or `locales/**`.

## Test plan

- `tests/unit/submit-guard.test.ts`: cases (a)–(d) in D8. The test uses a deferred promise to hold the first run open, so no timers are needed.
- `bun run typecheck:web`: covers `Button` `id` and `aria-describedby` pass-through and the helper signature.
- `bun run lint:i18n`: no key churn.
- `bun run design:lint`: stays green. Rule 8 is unaffected because no button-like class is added.
- `bun run test`: the full unit suite.
- Browser: the Preview Verification steps. These are the only check of the end-to-end "one POST" property for the real handlers.

## Risks

| Risk | Mitigation |
|---|---|
| Duplicates still possible from two tabs or a client retry, because neither route is idempotent | Out of scope (an API/DB change needs an ADR). Recorded as a follow-up with the evidence above. |
| `value_chain_link` duplicates already in the dev or prod DB from past double clicks | Not checked. A read-only query by `dba` (group by project, from, to and direction having count > 1) is listed as a follow-up. |
| The guard is never released (an exception outside `try`) and the button stays dead | The release is in `finally` (helper) and validation runs before the guard is taken. Test (c)/(d) covers throw paths. |
| Focus lost to `body` after the disable/enable cycle | D4 focus restoration, checked in step 6. |
| F1 feedback inside the wrapper `<div>` makes the button stretch | The wrapper becomes `grid gap-1 justify-items-start`, so the button keeps its intrinsic width. Checked at 1280 and 375. |
| N1–N3 notes now look smaller than before | Intended: they match neighbouring notes and the design guide meta row. |
| The helper and the WaccPanel inline guard are two patterns | WaccPanel migration is listed as a follow-up. The helper has the same semantics. |

## Follow-ups (not in this change)

1. **Undefined-class triage** (owner `design-system-agent`, implemented by `frontend-engineer`): the sweep table above. Start with `num` (56 uses, probably meant `col-num`, likely misaligned figures) and `note` (61 uses). Then decide whether design-lint should grow a general undefined-class rule backed by the Tailwind compiler, as the sweep showed is feasible, once the list is at zero.
2. **Server idempotency for `value-chain-links` and `target-costing` POSTs** (owner `data-architect` / `backend-engineer`, ADR required). Options: an idempotency key header, or a unique `(project_id, from_industry_id, to_industry_id, direction)` on `value_chain_link` while it stays active.
3. **Duplicate-row check** on `value_chain_link` (owner `dba`, read-only).
4. **Migrate `WaccPanel.tsx` to `runExclusive`** and, once a fourth call site appears, extract a shared `SubmitFeedback` component.
5. **Sibling defect found in review (not fixed here)**: `TargetCostingPanel.tsx:104` calls `useTranslations(...)` inside `useProposal`, which runs from an `onClick` handler, outside render. React rejects hook calls outside render, so "Use this price" probably throws before it fills the price. This was not reproduced (see Review notes). The fix is to delete the shadowing `const t = …` line, because the outer `t` (`:50`) has the same namespace. It is listed as D11 so it can ride along in the same PR if approved.

## Files touched

- `app/web-next/app/projects/[id]/proxy-chain/page.tsx`: N1, N2, F1 (guard, pending, local feedback, de-duplication). `useRef` is added to the `react` import (`:3`).
- `app/web-next/components/business-case/TargetCostingPanel.tsx`: F2 (guard, pending, local feedback, de-duplication). `useRef` is added to the `react` import (`:9`). With D11, the shadowing `t` at `:104` is also removed.
- `app/web-next/components/wacc/WaccPanel.tsx`: N3 (one `className` on `:1518`) only.
- `app/web-next/lib/submit-guard.ts` (new) and `tests/unit/submit-guard.test.ts` (new), if D8 is approved.

All three UI files are already `"use client"`.

## Review notes (platform-lead)

- **Surfaces examined**: UI (the three files, `components/ui.tsx` Button API, `styles.css`, the design guide meta row, the `.helper-note` removal note, and the en/ko locale keys), API (both POST route handlers), DB (`createValueChainLink`, the `value_chain_link` indexes across migrations, and the `recordTargetCostAnalysis` insert), and tests (the `renderToStaticMarkup` harness limits).
- **Not examined**: ops and runtime (Docker, 7749). Not needed, because nothing deploy-related changes. The calibration path's handling of duplicate `value_chain_link` rows was also not read.
- **Verified by reading code**: N1–N3 and F1–F2 at the cited lines. No `.note-line` selector, ever. Both POSTs insert a fresh ULID row with no unique key. `Button` passes through `disabled`, `id` and `aria-*`. The four i18n keys exist in both locales. The WaccPanel guard, pending and feedback pattern. The undefined-class sweep result (Tailwind compiler plus `styles.css` selectors, static `className="…"` literals only).
- **Could not verify**: the rendered look of N1–N3 before and after (not rendered for this design). Whether existing DBs already hold duplicate links. Dynamic `className={…}` classes (outside the sweep). The runtime failure of `useProposal` (D11, inferred from the React rules of hooks, not reproduced). Whether a held Enter on a focused `<button>` auto-repeats `click` in every target browser (checked in preview step 6).
- **Needs judgement (user)**: D1, D8, D9, D10 and D11, listed with recommendations in the dispatch summary.
