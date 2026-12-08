---
lang: en
date: 2026-12-08
status: proposed
owner: platform-lead (design), frontend-engineer (implementation), pm (dispatch)
related: docs/design-system/design-guide.md, docs/design-system/design-accessibility.md, ADR-0115, ADR-0184, ADR-0208
spec: 2026-12-08-wacc-confirm-feedback-design
---

# Design — WACC Confirm Button Feedback (S8 `/projects/{id}/wacc`)

## Problem

Verified in a browser on the dev site. On `/projects/{id}/wacc` (`app/web-next/components/wacc/WaccPanel.tsx`), users report that the confirm button (`stages.s8.wacc.waccPanel.confirmWithThisValue2`, "Confirm with this value") "does not work". Reading the code confirms the cause:

| # | Defect | Evidence |
|---|---|---|
| D1 | Submit feedback is rendered only at the top of the panel. The confirm buttons sit at the bottom of a page about 5000px tall, so the result of a click appears off-screen. Scroll position and the area near the button do not change. | `WaccPanel.tsx:1190-1195` (only render site for `error`/`message`); buttons at `:1695` (direct) and `:2045` (CAPM) |
| D2 | A direct-mode save that succeeds sets **no** success message at all. It sets only `saveWarnings` and reloads. | `submitDirect` `:1138-1166` (no `setMessage` call) |
| D3 | The success line has no live-region role, so screen readers never announce it. | `:1195` (plain `<p>`) |
| D4 | The button is always enabled and has no pending state. A slow POST can be submitted twice, and nothing shows that a request is in flight. | `:1695`, `:2045`; `submitCapm` `:1096`, `submitDirect` `:1138` |
| D5 | When the same validation error repeats, the screen does not change at all. `setError(null)` followed by `setError(sameText)` in one synchronous handler is batched by React into no DOM change. | `submitCapm` `:1098-1107` |
| D6 | The missing-components error shows raw registry keys, e.g. the message `stages.s8.wacc.waccPanel.capmComponentsMissingP1` filled with `wacc.risk_free, wacc.erp, wacc.beta_unlevered \| wacc.beta_levered` ("CAPM components missing: …"). | `:1106` joining `capmComponentGaps()` output (`db/lib/wacc-components.ts:326-340`) |
| D7 | Both confirm buttons use class `primary-button`, and no CSS rule defines it. The filled-primary style in Onyx 3.0 is `.btn-primary` (`app/web-next/app/styles.css:3938`), so the button does not look like the screen's primary action. | `grep primary-button app/web-next/app/styles.css` returns nothing |

These defects break Onyx principle **P4**: "Every create/update/delete has … visible success/failure feedback" (`docs/design-system/design-guide.md:46`).

## Scope

### In scope

1. **Inline feedback next to the confirm button, in both forms (CAPM and direct).** One feedback region renders right after the button in each `<form>`.
2. **Roles.** Errors render as `role="alert"`. Success and pending render inside an always-mounted `role="status"` region (`aria-live="polite"`, `aria-atomic="true"`).
3. **Pending state.** While a request is in flight, the button is `disabled` and its label changes to `common.saving` ("Saving..."; ko copy in `locales/ko.json`). A ref guard in each submit handler stops a second submit (Enter key or double click) until the first one settles.
4. **Re-announce on repeat.** Each submit increments a feedback sequence number. The number is used as the React `key` of the message element, so a repeated identical error re-mounts: it shows again visibly and is announced again (fixes D5).
5. **Direct-mode success message.** `submitDirect` shows `savedRunP1P2` with the returned `run_id` (fixes D2). The API already returns `run_id` (`route.ts` response type used at `:1147`).
6. **Warnings hint.** If a save succeeds with `warnings`, the success message adds one line saying how many warnings there are and that they are listed in the status badge above. Without this hint, the warnings in `WaccStatusBadge` at `:1189` would be off-screen and easy to miss.
7. **Human-readable gap labels.** A pure UI helper maps every string that `capmComponentGaps()` can emit to a next-intl key. The UI joins the localized labels instead of raw keys. The API, `capmComponentGaps` and its keys do **not** change. An unknown gap string falls back to the raw string inside a `RawKey`-style code span, so a future gap is never silently dropped.
8. **ko/en next-intl keys** under `stages.s8.wacc.waccPanel` (ADR-0184), listed below.
9. **Scroll the feedback into view after submit.** Once a submit settles, call `scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })` on the feedback region. This honours `prefers-reduced-motion`, following the precedent at `GateDecisionPanel.tsx:93-94`. Focus handling is covered under Accessibility.
10. **Shared button.** Replace the undefined `primary-button` class with the shared `Button` (`variant="primary"`, `type="submit"`) from `components/ui.tsx:50`. It renders `.btn-primary` and passes through `disabled` and `aria-describedby` (fixes D7).

### Out of scope

- API (`app/web-next/app/api/projects/[id]/wacc/route.ts`), DB schema, and validation rules. None of them change. The server error text `Missing CAPM components: …` stays as it is. The UI validates before the POST and only shows a server error message when the server rejects a request the client accepted.
- `capmComponentGaps` output strings, including the Korean parenthetical in the `observed_de` gap (`wacc-components.ts:337`). The keys stay the API contract.
- Turning gap labels into links that jump to the relevant input step. This is a possible follow-up. It is not needed to fix "the button does nothing".
- Promoting the inline feedback to a new shared component in `ui.tsx`. `TargetCostingPanel.tsx:235` has the same undefined class. It is noted as a candidate, and fixing it needs its own design. This change keeps the feedback as a small local component inside `WaccPanel.tsx`.
- Viewer-role gating of the button. The behaviour is unchanged and the server already rejects viewer writes.

### Decision: the top-of-panel messages are de-duplicated

The top slot (`:1190-1195`) currently shows **both** load errors and submit results. After this change:

- **Submit-originated** errors and successes render **only** next to the button.
- The top slot keeps **load errors only** (`failedToLoadWaccInformation`, set in `load()` at `:890`). Those come from page load and belong at the page head.

Justification: if the same text appeared in two places, there would be two `role="alert"` regions, and screen readers would announce it twice. A sighted user would also see one message off-screen and one inline, which looks like two separate events. To make the split possible, `error` is divided into `loadError` (top) and a per-submit `feedback` state of `{ form: "capm" | "direct"; kind: "error" | "success"; text; seq }`. The `form` field makes sure feedback renders only inside the form that produced it. `load()` runs after a save, and if it switches `mode`, the stale feedback for the other form is not shown.

## Design detail

### State

- `loadError: string | null` (replaces the load use of `error`)
- `feedback: { form; kind; text; warningsCount?; seq } | null`
- `pending: "capm" | "direct" | null` plus `submittingRef` (ref guard against double submit)

The message element is keyed by `seq`. `submitCapm`/`submitDirect` set `pending` on entry (after synchronous validation passes) and clear it in `finally`. They set `feedback` on every exit path, whether validation error, server error or success.

### Gap label mapping (new pure helper)

New file `app/web-next/lib/wacc-gap-labels.ts`, with `capmGapLabelKey(gap: string): string | null`. It is an exact-string table covering all seven strings that `capmComponentGaps` can emit:

| `capmComponentGaps` string | i18n key (`…waccPanel.gap.*`) | en label (ko copy in `locales/ko.json`) |
|---|---|---|
| `wacc.risk_free` | `gap.riskFree` | Risk-free rate (Rf) |
| `wacc.erp` | `gap.erp` | Equity risk premium (ERP) |
| `wacc.tax_rate` | `gap.taxRate` | Corporate tax rate |
| `wacc.target_de` | `gap.targetDe` | Target D/E |
| `wacc.beta_unlevered \| wacc.beta_levered` | `gap.beta` | Beta (unlevered or levered) |
| `wacc.cost_of_debt \| wacc.debt_spread` | `gap.costOfDebt` | Cost of debt (Kd) or credit spread |
| `wacc.observed_de` followed by Korean prose (matched by prefix) | `gap.observedDe` | Observed D/E (needed to unlever the levered beta) |

The labels reuse the panel's existing terms (`rateRf`, `equityRiskPremiumErp`, `targetDE`, `costOfDebtKd`, `observedDEDebtEquity`), so the error uses the same words as the field headings. The `observed_de` row matches by its `wacc.observed_de` prefix, because its suffix is Korean prose that may be reworded upstream. An unmapped string returns `null`, and the UI renders the raw string as-is.

### New / reused i18n keys (`stages.s8.wacc.waccPanel`)

- New: `gap.riskFree`, `gap.erp`, `gap.taxRate`, `gap.targetDe`, `gap.beta`, `gap.costOfDebt`, `gap.observedDe`
- New: `savedWithWarningsP1` — en `{p1} warning(s) need your review — see the status badge above.`; the ko copy is in `app/web-next/locales/ko.json`
- Reused unchanged: `capmComponentsMissingP1` (its `{p1}` now receives localized labels), `enterTheConfirmedWaccValue`, `evidenceMustBeRecordedWhen`, `savedRunP1P2`, `failedToSaveTheWacc`, `failedToSaveTheWacc2`, `common.saving`, `common.savingPolite`
- `bun run lint:i18n` must pass (ko/en parity, jargon lint).

## Accessibility

This is the workspace ADR-0065 Accessibility section. The project's own `docs/adr/0065` and `0070` are different ADRs (kill criteria; MCP enforcement point). The ADR numbers in this design and the next section refer to the workspace template rule cited in `docs/governance/agents/execution-plan-templates.md` §5.1.

- **Target level**: WCAG 2.1 AA. Affected interactions are submitting the CAPM form, submitting the direct form, and reading the results of both.
- **Announced errors (4.1.3 Status Messages, 3.3.1 Error Identification)**: errors are `role="alert"`. Success and pending go through an always-mounted `role="status"` region. A live region inserted together with its content is announced unreliably, so the status region is always mounted. The `seq` key makes a repeated identical error announce again.
- **Error text is specific (3.3.1/3.3.3)**: missing components are named by their human-readable labels, not by registry keys.
- **Focus handling (2.4.3, 3.2.2)**: focus is **not moved** after submit. It stays on the confirm button, which is next to the feedback. The button gets `aria-describedby` pointing to the feedback element, so a screen reader reads the result again when the button is re-focused. Moving focus onto a `role="alert"` element would announce it twice and pull keyboard users away from the action. While pending, the button is `disabled`. When the request settles, focus is restored to the button if `document.activeElement` became `body` (some browsers drop focus when a focused control is disabled).
- **Visible to sighted users (P4)**: the feedback is placed right after the button and scrolled into view with `block: "nearest"`, so it is visible however far down the page the user is.
- **Not color-only (1.4.1; Onyx P5)**: every state shows icon + text + token color: `✕` + error text on `--red-fg`, `✓` + success text on `--green-fg`, pending label on the button. Only existing tokens are used and no hex values are hardcoded, so `design:lint` stays clean.
- **Contrast (1.4.3)**: only existing AA-tuned tokens are used.
- **Reduced motion (2.3.3, best practice)**: smooth scroll only when `prefers-reduced-motion` is not set.
- **Verification method**: (1) unit tests below; (2) `bun run design:lint`; (3) `bun run lint:i18n`; (4) a browser check with the accessibility tree (role and name of the feedback nodes, button `disabled` while pending, `aria-describedby` wired up); (5) an axe-core pass over the WACC page via the `accessibility-audit` skill rules, with zero new violations attributable to the touched nodes.

## Preview Verification

Workspace ADR-0070: a UI change is not done until it has been seen rendered.

- **Path**: the dev server on the dev port (7748, never the production port 7749), driven with the Playwright browser tools (`mcp__plugin_playwright_playwright__browser_*`): navigate, resize, fill, click, snapshot and screenshot. Use the openchrome tools if Playwright is unavailable. Log in as a non-viewer user who has project membership.
- **Breakpoints (2)**: desktop 1280×800 and mobile 375×812.
- **Key interactions, at each breakpoint:**
  1. CAPM form, **incomplete** (for example no ERP or beta): click confirm. Expected: `✕` alert next to the button with localized labels (no `wacc.` substring), in view without manual scrolling. Click again: the alert re-appears (re-mount) and no duplicate alert shows at the top of the panel.
  2. CAPM form, **complete**: click confirm. Expected: button shows the saving label (`common.saving`) and is disabled during the request, then a `✓` status built from `savedRunP1P2` ("Saved — run …") next to the button, plus the warnings hint if the response carried warnings.
  3. Direct form: a valid submit shows a success message next to its button. Choosing an entity with no rationale shows an inline alert.
- **Evidence to attach to the PR body**: screenshots for interactions 1 and 2 at both breakpoints, an accessibility-tree snapshot excerpt showing `role=alert`/`role=status` and the disabled button, and the `design:lint` and `lint:i18n` outputs. Data written by the complete-form check goes to the dev DB only, and the PR notes the test project id.

## Human-decision boundary

- Confirming the WACC stays a **human action**. Nothing auto-submits, auto-retries or pre-confirms. The pending state only blocks a duplicate of the person's own click.
- The feedback reports a **save result**, not an approval or a verdict. The copy uses "Saved" and "warning" (and their ko equivalents in `locales/ko.json`). It must not use "approved", "verified", "PASS" or similar wording in either locale, including the ko words for "approved" and "verification complete". No new PASS wording is added (CLAUDE.md Review Model).
- The existing note at `onConfirmationThisValueIs` stays next to the button. It says the value is recorded as the person-verified final value (source grade `user`). The success message does not restate or strengthen that claim.
- The mismatch note (`capmValueP1ConfirmedValue`) and save warnings stay advisory. They never block the save, consistent with ADR-0208's "warning only" rule at `WaccPanel.tsx:1048`.

## Acceptance criteria

1. After any CAPM or direct submit, the result (error or success) renders in the same form, immediately after the confirm button, and is in the viewport without manual scrolling at 1280 and 375 widths.
2. Errors have `role="alert"`. Success and pending text sit in an always-mounted `role="status"` (`aria-live="polite"`) region. The button's `aria-describedby` references the feedback element.
3. Submit-originated messages no longer render in the top slot. The top slot shows only load errors.
4. A repeated identical validation error visibly re-renders and is announced again.
5. During a request the button is disabled and labelled `common.saving`. A second click or Enter press sends no second POST (checked with network capture).
6. A successful direct-mode save shows `savedRunP1P2` with the run id.
7. The missing-components error contains no `wacc.` key for the seven known gaps, in either locale. An unknown gap string is still shown (raw).
8. `capmComponentGaps`, the API route and the DB are byte-for-byte unchanged (`git diff --stat` shows none of `db/**`, `app/web-next/app/api/**`).
9. The confirm buttons render `.btn-primary` through the shared `Button`. No `primary-button` remains in `WaccPanel.tsx`.
10. The success and error copy contains no approval or PASS wording (ko and en).
11. `bun run design:lint`, `bun run lint:i18n`, `bun run test` (unit) and the typecheck pass.

## Test plan

- **New `tests/unit/wacc-gap-labels.test.ts`**
  - Every string produced by real `capmComponentGaps(...)` calls maps to a non-null key. Cover at least: empty components; levered beta without observed D/E; unlevered beta present; debt spread present. The test calls the real function rather than copying strings, so if an upstream string changes the test fails instead of the label silently falling back.
  - Every mapped key exists in both `locales/ko.json` and `locales/en.json` under `stages.s8.wacc.waccPanel`.
  - An unknown string returns `null`.
  - No ko label contains `wacc.`.
- **New `tests/unit/wacc-confirm-feedback.test.ts`**
  - Pure reducer/helper tests for the feedback state, if the engineer extracts one (recommended, for example `nextFeedback(prev, event)` in `app/web-next/lib/wacc-confirm-feedback.ts`). Check that `seq` increments on every submit, including identical errors; that `form` scoping hides feedback from the other form; and that the warnings count is carried.
  - A render check using the existing `renderToStaticMarkup` + `NextIntlClientProvider` pattern (`tests/unit/calibration-panel-render.test.ts`) on the local feedback component. Error output contains `role="alert"` and `✕`; success contains `role="status"` and `✓`; pending shows the disabled button with the saving label; a forbidden-wording regex (English terms `approved|PASS|verified`, plus the ko words for "approved" and "verification complete" kept in the test file) finds no match in the rendered success text, in either locale.
- **Existing `tests/unit/wacc-components.test.ts`** stays green and unchanged, which proves the API contract held.
- **Browser**: the Preview Verification interactions above.

## Risks

| Risk | Mitigation |
|---|---|
| `load()` after a save switches `mode`, unmounting the form whose feedback was just shown | `feedback.form` scoping; mode only flips direct↔capm when the component set changes kind. Verified in interaction 3. |
| Disabling the focused button drops focus to `body` in some browsers | Restore focus to the button when the request settles if `activeElement === body`. |
| `capmComponentGaps` strings change upstream (for example the Korean parenthetical) | Prefix match for `observed_de`. The test runs against real function output and fails on drift. Unknown strings fall back to raw and are never dropped. |
| Live-region chattiness (pending, then success) | The pending text uses the polite region. Success replaces it atomically. Errors alone are assertive. |
| Two `.btn-primary` buttons visible at once | Only one form is mounted at a time (`mode`). The engineer confirms in the rendered check that no other filled primary appears in the same section. |
| Server-side 400 text is English (`Missing CAPM components: …`) | It is shown only when the server rejects a request the client accepted, which should not happen after client validation. It is out of scope and recorded here. |

## Files frontend-engineer will touch

- `app/web-next/components/wacc/WaccPanel.tsx`: state split (`loadError` / `feedback` / `pending`), submit handlers, local feedback component, shared `Button`, top-slot de-duplication
- `app/web-next/lib/wacc-gap-labels.ts` (new): gap string → i18n key map
- `app/web-next/lib/wacc-confirm-feedback.ts` (new, optional but recommended): pure feedback-state helper
- `app/web-next/locales/ko.json`, `app/web-next/locales/en.json`: new keys under `stages.s8.wacc.waccPanel`
- `tests/unit/wacc-gap-labels.test.ts` (new)
- `tests/unit/wacc-confirm-feedback.test.ts` (new)

Not touched: `db/**`, `app/web-next/app/api/**`, `app/web-next/components/ui.tsx`, `TargetCostingPanel.tsx`.

## Review notes (platform-lead)

- **Surfaces examined**: UI (`WaccPanel.tsx`, `ui.tsx`, `styles.css`, locales) and the gap-key contract in `db/lib/wacc-components.ts` and `app/api/projects/[id]/wacc/route.ts`, read-only.
- **Not examined**: ops (`scripts/`, Docker), DB runtime. Not needed, since this change touches neither.
- **Verified by reading code**: D1–D7 at the cited lines.
- **Could not verify**: whether some browser's default `<button>` styling hides D7 on the dev site (the button is visible per the reporter), and the actual POST latency that would make D4 user-visible.
- **Needs judgement (user)**: the decisions summarised in the dispatch report: de-duplicating the top slot, not moving focus, reusing `Button` over `PrimaryAction`, the warnings hint, and the label wording.
