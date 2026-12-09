---
lang: en
date: 2026-12-09
status: approved
owner: ux-designer-agent (design), frontend-engineer (implementation), pm (dispatch)
related: docs/designs/2026-12-09-server-side-idempotency-design.md, docs/designs/2026-12-09-note-line-and-double-submit-design.md, docs/design-system/design-guide.md, docs/design-system/design-accessibility.md, ADR-0209, ADR-0184
spec: 2026-12-09-duplicate-link-feedback-design
---

# Design — Duplicate-Link Feedback on the Proxy-Chain Link Form

> **Approval**: Approved by the user on 2026-12-09. Implementation is sequenced in bundles A to E, in order; status stays `approved` until merge.

## JTBD

- **Persona**: deal analyst registering value-chain links on the proxy-chain page (S9 DD workspace).
- **Job**: record one upstream/downstream edge and know, without reading the table, whether the system stored it.
- **Input to output**: the form submit (two industry ids plus grades) returns one of: created (201), replayed (200), duplicate edge (409 `duplicate_link` with `details.existing_link_id`), or key gone (409 `idempotency_resource_gone`). The person must leave the interaction knowing one fact: stored or not stored, and where the record is.

## Problem

After PR #1064/#1065 the 409 `duplicate_link` shows the generic `errors.codes.duplicate_link` text as an info message. It names no edge, does not say that nothing new was stored, and gives no way to see the existing link. `idempotency_resource_gone` falls into the generic error alert with a text that does not say what to do.

Evidence (main `5f600634`): `app/web-next/app/projects/[id]/proxy-chain/page.tsx` lines 148-157 (the catch branch reports `e.message` as `info`), lines 305-316 (the feedback region), `lib/idempotency-key.ts` (`feedbackKindOfFailure`, `shouldSettleAfterFailure`), `lib/api.ts` (`ApiError` carries `code` and `details`, so `existing_link_id` is available client-side).

## Data available client-side (for naming the edge)

- The form holds only typed industry ids (`form.from_industry_id`, `form.to_industry_id`). The inputs are free text; there is no picker.
- `view.links[]` rows carry `id`, `from_industry_ko`, `to_industry_ko`. After the 409 the page already calls `load()`, so the existing row (matched by `details.existing_link_id`) appears in the list. This is the one reliable source of names.
- `view.bindings[]` carries `industry_id` and `industry_name` for bound industries (a secondary lookup for the typed ids).
- The industry search (`GET /api/industries?q=`) exists but is for binding, section ①. It is not called here: an extra network call inside an error path adds a failure mode for no gain.

Naming rule (pure function, in order): (1) the matched list row, as "from name to to name"; (2) else bound-industry names for the two typed ids; (3) else the typed ids themselves. Never block the message on a lookup.

## Pattern and components

- Pattern: the standard list-plus-registration screen in `design-screens.md` (list, search, registration). No new layout.
- Components: existing `Button` (primary, unchanged), the existing feedback region `#proxy-link-create-feedback`, the existing `status-chip` class for the link badge, tokens `--muted-fg`, `--fg`, `--green-fg`, `--red-fg`, `--fs-caption`. No new tokens, no new components, no icon registration.
- Single primary action: "Register link", unchanged. The new "Show existing link" control is a text-style `btn-ghost btn-sm` secondary action.

## Design

### 1. `duplicate_link` (409): informational, names the edge, states nothing was stored, links to the existing row

Message intent (one sentence plus one action): "That edge already exists: {from} to {to}. Nothing new was stored, and the values you entered were not applied." Action: "Show existing link".

- The text states three facts in order: the edge exists, which edge, nothing new stored. The server's reason that revising is unsupported is kept as a second short clause so the person knows why their different grades were not applied.
- **Show existing link** (shown only when `details.existing_link_id` is present and the row is in `view.links` after reload): a native `button type="button"`. On activation it scrolls the row into view, sets `tabIndex={-1}` on the `tr`, moves focus to it, and applies a transient highlight (`status-chip`-style outline using the existing accent token, plus a visually-hidden text "existing link" so it is not colour-only). The row needs a stable `id` of `proxy-link-row-{id}`.
- If the id is absent or not in the list: the action is omitted and the message still names the edge from the typed ids. Do not render a dead control.
- Form values stay (unchanged from D7) so the person can compare against the existing row.
- Focus: stays on "Register link" when the message appears (no focus steal from a polite status). Focus moves only when the person activates "Show existing link". After the move, the next Tab continues in table order; Shift+Tab returns toward the form. The highlight clears on blur or after the next submit.
- The list reload does not move focus.

### 2. Role and visual treatment

- Role: `role="status"` (`aria-live="polite"`, already the always-mounted region). The intent (the record exists) is satisfied, so it must not interrupt. This matches the idempotency design Accessibility section (4.1.3) and decision D7 UI outcomes.
- Why not `alert`: nothing failed from the person's goal view; an assertive announcement would signal an error that is not one.
- Not colour-only: leading glyph kept (`ℹ`) plus the words "already exists" and "Nothing new was stored"; colour stays neutral (`--fg` for the sentence, `--muted-fg` for the secondary clause). The action is a labelled button, not a colour change. The table highlight has the sr-only label above and an outline, not only a background tint.
- Re-announcement: the message stays keyed by `seq` so a repeated duplicate is announced again.
- Contrast: all tokens are existing AA pairs in both themes; no new colour is introduced.

### 3. `idempotency_resource_gone` (409)

- Meaning: a retry key matched an earlier request, but the link that request created was removed (industry cascade). Nothing was stored by this retry. The client already settles (drops) the key.
- Severity: **warning-level status, not error alert** is rejected; recommended is `role="alert"` with the existing error treatment, because the person's goal (a stored link) is not met and they must act. Visual: existing `✕` plus `--red-fg`.
- Wording intent: "The link saved by your earlier attempt no longer exists, so nothing was stored this time. Submit the form again to register it." Keep the form values (do not clear) so one press of the primary button retries with a fresh key.
- Recovery action: the primary button itself; no new control. After the message, focus stays on "Register link". The generic `errors.codes.idempotency_resource_gone` text already says "Submit again"; the page-level text adds "nothing was stored".

### 4. Replay (200), for completeness

Unchanged: `linkReplayed` is already specific. Verify only that it says in words that no duplicate was created (it does).

### 5. i18n keys

All in the proxy-chain namespace next to `linkReplayed` (`app/web-next/locales/en.json` line ~9093 and `ko.json`). Placeholders use ICU `{from}` and `{to}`.

| Key | English text | Korean intent (described in English) |
|---|---|---|
| `linkDuplicateNamed` | `That edge already exists: {from} to {to}. Nothing new was stored, and the values you entered were not applied.` | Plain native-Korean sentence stating the edge exists, names the two industries, and says nothing was stored or applied. |
| `linkDuplicateUnnamed` | `That edge already exists. Nothing new was stored, and the values you entered were not applied.` | Same sentence without names, used only if both ids are empty (defensive). |
| `linkDuplicateShowExisting` | `Show existing link` | Short imperative button label meaning "view the existing link". |
| `linkExistingRowSr` | `Existing link` | Screen-reader-only label on the highlighted row. |
| `linkGoneNothingStored` | `The link saved by your earlier attempt no longer exists, so nothing was stored this time. Submit the form again to register it.` | States the earlier record is gone, that nothing was stored now, and the next step is to submit again. |

Reuse: no change to `errors.codes.duplicate_link` or `errors.codes.idempotency_resource_gone` (other callers and MCP still use them). The page chooses its own text by `code` before falling back to `e.message`. Korean copy reviewed by `i18n-specialist`, native-Korean-first. `bun run lint:i18n` must pass for both locales.

### 6. Target costing panel (`components/business-case/TargetCostingPanel.tsx`)

- `duplicate_link` does not apply: the target-costing route has no unique-edge rule (history semantics, no key gives a new row by design).
- `idempotency_resource_gone` could in principle apply to a replayed key whose analysis row is gone. It is the same meaning, so use the same severity and recovery (alert, keep values, press Save again). The panel currently routes it through the generic error alert with the generic code text, which already says "Submit again". Recommended: add one panel key `savedGoneNothingStored` with the "nothing was stored" clause only if the generic text proves unclear in review; otherwise no panel change.
- The panel has no `info` branch and needs none.
- The replay text (`savedReplayed`) is unchanged.

### 7. Pure mapping function

Add to `lib/idempotency-key.ts` (no React, no DOM) a function the page calls instead of reading `e.message` directly:

`describeLinkFailure(err, ctx)` where `ctx` is `{ typedFrom, typedTo, links, bindings }` returns `{ kind: "info" | "error", textKey, params, existingLinkId | null }`. The component only renders it and wires the "Show existing link" button. This keeps the matching rule testable.

## CRUD and linkage

- List: unchanged links table; gains `id` on rows and the highlight state.
- Search and register: unchanged (section ① industry search, section ② registration form).
- Stage linkage: unchanged; this is feedback only.

## Test plan

New pure tests in `tests/unit/idempotency-key.test.ts` (or a new `duplicate-link-feedback.test.ts`), no DB, no server:

1. `duplicate_link` with `existing_link_id` found in links: names from the row, kind `info`, `existingLinkId` set.
2. Same code, id not in links, both typed ids bound: names from bindings.
3. Same code, no names anywhere: typed ids used in `{from}`/`{to}`.
4. Same code, no typed ids: `linkDuplicateUnnamed`.
5. `idempotency_resource_gone`: kind `error`, textKey `linkGoneNothingStored`.
6. `422`, `400`, `500`, network error: kind `error`, textKey is the generic fallback (unchanged behaviour).
7. `shouldSettleAfterFailure` and `feedbackKindOfFailure` regression (existing tests keep passing).

Plus `bun run typecheck:web`, `bun run lint:i18n`, `bun run design:lint`, `bun run test`.

## Preview Verification

Dev server on port 7748 only (never 7749), Playwright browser tools, non-viewer member, writes to the dev DB. Dev chunk caching: after the first build of the changed page, do a hard refresh (Cmd+Shift+R) before judging results, otherwise a stale chunk shows the old message. Breakpoints 1280x800 and 375x812.

1. Register an edge (201). Register the same edge again with a different elasticity. Expected: info message naming the edge, "Nothing new was stored", the "Show existing link" button, form values kept, list unchanged (one row).
2. Activate "Show existing link" with the keyboard (Tab to it, Enter). Expected: the table region scrolls to the row, focus lands on the row, highlight plus sr-only "Existing link" present. At 375px the table-scroll region scrolls horizontally if needed and the row is still visible vertically.
3. Delete the industry binding cascade case (or intercept to force `idempotency_resource_gone` with `page.route` returning 409): expected `role="alert"` with the "nothing was stored, submit again" text, form values kept; pressing "Register link" sends a new key.
4. Screen-reader tree (`browser_snapshot`): after step 1 the message sits inside the `status` region and the button is named; after step 3 it sits in `alert`. Focus remains on "Register link" until the person activates the show button.
5. Keyboard only: whole flow with Tab, Enter, Shift+Tab; no keyboard trap; no focus loss to `body`.
6. Both themes: light and dark, message and highlight legible; the message is understandable with colour removed (grayscale emulation).
7. Target costing: replay still shows the success text; forced 409 gone shows the alert; no layout shift.

Evidence in the PR body: screenshots at both widths, accessibility-tree excerpts, lint outputs.

## Accessibility checklist

- WCAG 2.1 AA; both themes; tokens only.
- 4.1.3: polite status for the duplicate, alert for the gone case; `seq`-keyed re-announcement.
- 1.4.1: words plus glyph plus sr-only row label plus outline; not colour only.
- 2.1.1 / 2.4.3 / 3.2.2: native buttons, focus moves only on explicit activation, no focus steal.
- 3.3.1 / 3.3.3: the message identifies the problem and suggests the next step.
- Responsive minimum 375px; no icon-only control, so no new icon registration.

## Handoff to frontend-engineer

- Reasoning: the person needs "stored or not, and where is it", not an error code. A polite status plus a one-step jump to the existing row answers both without interrupting.
- Real contracts: `POST /api/projects/{id}/value-chain-links` 409 `duplicate_link` with `error.details.existing_link_id`; 409 `idempotency_resource_gone`; `ApiError.code` and `ApiError.details` from `lib/api.ts`; `GET` links view (`view.links[].id`, `from_industry_ko`, `to_industry_ko`) and `view.bindings[]`.
- Measurable success criteria: (a) in the duplicate case the visible text contains both industry names (or ids) and the substring for "Nothing new was stored" in both locales; (b) one keystroke (Enter on the button) puts focus on the existing row; (c) the accessibility tree shows the message in `status` for the duplicate and `alert` for the gone case; (d) zero new axe violations; (e) all pure-mapping tests pass.
- Escalations to `design-system-agent`: none expected. If a highlight style is required beyond existing tokens, escalate before inventing one.

## Decisions needing user approval

1. **Message names the edge using the list row, then bindings, then typed ids.** Recommendation: approve. Avoids extra network calls.
2. **Add a "Show existing link" action that scrolls and focuses the existing row.** Recommendation: approve; alternative is text-only (cheaper, but the analyst has to scan the table).
3. **Duplicate stays a polite `status`, not `alert`.** Recommendation: approve (consistent with the idempotency design).
4. **`idempotency_resource_gone` is an `alert` with a "nothing was stored, submit again" page-level text, form values kept.** Recommendation: approve.
5. **Target costing: no change except an optional gone-case text.** Recommendation: leave the panel alone until review shows the generic text is unclear.
6. **Leave `errors.codes.*` generic texts untouched; add page-level keys.** Recommendation: approve (MCP and other callers still rely on the generic text).

## Open risks

- The existing row may not be in `view.links` if the list is paginated or filtered; the action is then omitted and only the text remains. Needs a quick check of the load endpoint before implementation.
- Free-text industry ids mean a typo produces ids, not names, in the fallback; acceptable, but a picker would be the real fix (out of scope).
- Focus on a `tr` with `tabIndex={-1}` inside a scrollable region needs screen-reader verification (NVDA or VoiceOver) beyond the accessibility-tree snapshot.
- Korean copy is not yet written; it needs `i18n-specialist` review.
- Dev chunk caching can make the preview show stale text; hard refresh before judging.
