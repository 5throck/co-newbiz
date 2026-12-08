---
lang: en
date: 2026-12-09
status: implemented
owner: platform-lead (design), frontend-engineer (implementation), design-system-agent (lint rule), pm (dispatch)
related: docs/design-system/design-guide.md, docs/design-system/design-components.md, docs/design-system/design-accessibility.md, ADR-0119, ADR-0121, ADR-0184, docs/designs/2026-12-08-wacc-confirm-feedback-design.md
spec: 2026-12-09-primary-button-class-cleanup-design
---

# Design — Remove the Undefined `primary-button` Class (Proxy Chain, Reports, Target Costing)

## Problem

The class `primary-button` has no CSS rule anywhere. The buttons that use it render with the browser's default `<button>` style instead of the Onyx 3.0 filled primary (`.btn-primary`). PR #1061 fixed this for `WaccPanel.tsx` (defect D7 in `2026-12-08-wacc-confirm-feedback-design.md`). Four uses remain.

### Evidence (verified at `cc75bf89`)

| # | File:line | Element | Current state handling |
|---|---|---|---|
| U1 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:256` | "Create link" (`createLinkCta`) inside the link form of section ② | No `disabled` and no pending label. Wrapped in a bare `<div>` inside a `grid gap-2` form. |
| U2 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:295` | "Calibrate" (`calibrateCta`) in section ③ | `disabled={calibrating}`, label switches to `calibrating`. Sits in a `flex gap-2 items-center flex-wrap` row next to a hint. |
| U3 | `app/web-next/app/projects/[id]/reports/page.tsx:156` | "Save" (`saveBtn`) in the S11 new-snapshot section | `disabled={busy}`, label switches to `common.saving`. Sits in a `flex gap-2 mt-2 flex-wrap` row. |
| U4 | `app/web-next/components/business-case/TargetCostingPanel.tsx:235` | "Save gap analysis" (`saveGapAnalysis`), `type="submit"` | No `disabled` and no pending label. Has `justify-self-start` inside a `grid gap-3` form. |

Checks that confirm no definition exists:

- `grep -rn primary-button` over `app/web-next/{app,components,lib}`, `scripts/` and `docs/design-system/` finds only U1–U4 and a doc comment at `app/web-next/lib/deal-overview-view.ts:21` (prose, not a class).
- `app/web-next/app/styles.css` is the only stylesheet in `app/web-next` (`find -name '*.css'`). It has no `.primary-button` selector.
- There is no Tailwind config file. Tailwind v4 is wired through `postcss.config.mjs` → `@tailwindcss/postcss` and `@import "tailwindcss"` (`styles.css:1`). `primary-button` is not a Tailwind utility.

### Sibling defect found during review

A sweep of every button-like class token used in `className="…"` literals (`btn` / `button` in the name) against `styles.css` finds **one more undefined class**: `outline-button`. It has 2 uses, both in the same file as U4:

| # | File:line | Element |
|---|---|---|
| S1 | `TargetCostingPanel.tsx:198` | "Price draft (web search)" (`priceDraftWebSearch`), `disabled={drafting}` |
| S2 | `TargetCostingPanel.tsx:211` | "Use this price" (`useThisPrice`), `outline-button btn-sm` |

All other button-like tokens resolve: `btn-ghost`, `btn-sm`, `btn-primary`, `btn-danger`, `btn-premium`, `sidebar-collapse-btn`, `topbar-icon-btn`, `sizing-rerun-btn`, `member-name-btn`.

`.note-line` is also undefined (3 uses: `proxy-chain/page.tsx:194`, `:257`, `WaccPanel.tsx:1518`). It is on `<p>` elements, so it falls outside a button cleanup. It is recorded as a follow-up below.

## Scope

### In scope

1. **U1–U4 → shared `Button variant="primary"`** from `app/web-next/components/ui.tsx:50`, the same fix PR #1061 applied in `WaccPanel.tsx:1772` and `:2130`.
2. **S1–S2 → shared `Button` (ghost variant)**. **Needs user approval** (see Decision D4). It is in the same file, has the same root cause and the same fix, and the lint guard in item 3 depends on it.
3. **Lint guard**: a new design-lint rule 8 that fails when a button-like class token has no selector in `styles.css`, plus a fixture test (Decision D5).

### Out of scope

- Any behaviour change. No new pending or disabled state is added to U1, U4 or S2. The existing `disabled` and label swaps on U2, U3 and S1 are kept exactly as they are. Click handlers, submit handlers, API calls and i18n keys do not change.
- A pending state for U1 (`createLink`) and U4 (`submit`). Neither guards against a double submit today. That is a real gap, but fixing it changes behaviour and needs its own design. It is recorded as a follow-up.
- `.note-line` (non-button paragraph class). Follow-up.
- `components/ui.tsx` and `styles.css`. Neither changes. Defining a `.primary-button` alias in CSS was considered and rejected: it would add a second name for `.btn-primary`, which goes against ADR-0121's "one shared primitive" direction.
- `db/**`, `app/web-next/app/api/**`, locales, and ops. None of them change.

## Decisions

### D1 — Use the shared `Button`, not a raw `className="btn-primary"`

`Button` (`ui.tsx:50-71`) has this API:

- `variant?: "primary" | "ghost" | "danger"` (default `"ghost"`) maps to `.btn-primary` / `.btn-ghost` / `.btn-danger`. `size?: "sm"` adds `.btn-sm`.
- It spreads every `React.ButtonHTMLAttributes`, so `disabled`, `onClick`, `type` and `aria-*` pass through unchanged.
- `type="button"` is set **before** `{...rest}`, so the default is `button` and an explicit `type="submit"` overrides it.
- A caller's `className` is appended after the variant class, so layout utilities survive.

The states the swap needs already exist in CSS:

- **Disabled**: `.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }` (`styles.css:3955`). The ghost variant has its own disabled styling.
- **Hover**: `.btn-primary:hover` uses `--primary-strong` (`styles.css:3954`).
- **Focus ring**: the global `:focus-visible` rule in `@layer base` (`styles.css:319-322`, `outline: var(--border-width-strong) solid var(--accent)`, offset `--focus-ring-offset`) applies to every button. `.btn-primary` does not override `outline`. No component-level focus rule is needed.
- **Narrow screens**: under `max-width: 640px`, `.btn-primary, .btn-ghost` wrap long labels (`styles.css:4385`).

`Button` was chosen over `PrimaryAction` (`ui.tsx:95`) to match the PR #1061 precedent and to keep the change a pure swap. `PrimaryAction` adds viewer-role blocking and a required `disabledReason` text, both of which are behaviour changes. All four call sites already render only when `canAct` (U1–U3) or are reached only through the S8 tab, and the server rejects viewer writes either way.

Rejected alternative: a raw `<button className="btn-primary">`. It works visually (it is used 49 times), but ADR-0121 directs new or touched code to the shared primitive, and PR #1061 set that precedent for this exact defect.

### D2 — Swap only; no pending or disabled changes

| # | Props after the change |
|---|---|
| U1 | `<Button variant="primary" onClick={() => void createLink()}>` — still no `disabled` |
| U2 | `<Button variant="primary" disabled={calibrating} onClick={() => void runCalibrate()}>` — label swap kept |
| U3 | `<Button variant="primary" disabled={busy} onClick={() => void save()}>` — label swap kept |
| U4 | `<Button variant="primary" type="submit" className="justify-self-start">` — still no `disabled` |
| S1 | `<Button disabled={drafting} onClick={fetchDraft}>` (ghost, default size) — label swap kept |
| S2 | `<Button size="sm" onClick={() => useProposal(p)}>` (ghost) — `btn-sm` keeps the existing size |

There is one visible side effect and no behavioural one. U2, U3 and S1 now show the Onyx disabled look (50% opacity, `not-allowed` cursor) while they run, instead of the browser's default grey. That is the intended design-system state.

### D3 — Layout classes and wrappers to preserve

- **U4 `type="submit"` is mandatory.** `Button` defaults to `type="button"`. Dropping `type="submit"` would stop the form from submitting. This is the one place where a careless swap breaks behaviour. Acceptance criterion 3 checks it.
- **U4 `justify-self-start`** is kept. The parent is a `grid` (`TargetCostingPanel.tsx:196`). Without it, the now-styled button (`display: inline-flex` is still a grid item) would stretch to the 560px form width.
- **U1 wrapper `<div>`** is kept. It stops the button from stretching inside the `grid gap-2` link form, which is the same job `justify-self-start` does in U4. The swap should not "simplify" it away.
- **U2, U3 and S1** sit in `flex … flex-wrap` rows and need no extra class.
- **Explicit `type="button"`** on U1–U3 may be dropped (it is the `Button` default) or kept. Either way it is behaviour-neutral. The engineer keeps it to keep the diff obvious.

### D4 — Include `outline-button` (S1, S2)? Recommended: yes (needs user approval)

Reasons to include it: it is the same defect in the file already being edited (2 lines). Leaving it means the target costing panel goes on showing two unstyled buttons next to a newly styled one. It also lets the lint guard (D5) be a general rule rather than a one-name deny-list.

Mapping: "outline" is a secondary, non-filled action. In Onyx that is `btn-ghost` (ADR-0119: one filled primary per section). U4 is the section's single primary, so S1 and S2 must not become primary.

If the user declines: S1 and S2 stay as they are, and rule 8 in D5 shrinks to a literal deny-list (`primary-button` only). Otherwise it would fail on `outline-button`.

### D5 — Lint guard: design-lint rule 8 (worth it)

Two undefined button classes reached production unnoticed, and the existing rule 7 (class-less `<button>`) cannot catch a button that has a class name with no CSS behind it. The guard is cheap, deterministic, and follows the existing pattern.

- **File**: `scripts/co-newbiz/design-lint.ts`. It is project-owned: there is no copy under the workspace `templates/`, while `scripts/design-lint.ts` is delivered by `templates/common` and must **not** be edited. Bump the header to `@version 1.6.0` and add item 8 to the header list.
- **Rule**: collect the class selectors defined in `app/web-next/app/styles.css` once. For every static `className="…"` literal in the scanned `.tsx` files, any whitespace-separated token matching `/(^|-)(btn|button)(-|$)/` must have a `.<token>` selector in `styles.css`. Message: `<file>:<line>: class "<token>" has no rule in styles.css — use the shared Button (components/ui.tsx) or a defined btn-* class`.
- **Why a name pattern, not every token**: Tailwind utilities (`justify-self-start`, `mt-2`) come from the framework rather than `styles.css`, so checking every token would need a Tailwind resolver. Button-like names are where this defect class lives, and today every such token except the two being removed resolves (sweep above), so the rule starts green.
- **Known limit**: template literals and expressions (`className={…}`) are not scanned, which matches how rule 7 is scoped. This is recorded under "could not verify" in the review notes.
- **Owner**: `design-system-agent`, which owns design-lint per its charter. It lands in the same PR as the swap, so the rule is green on merge.
- **Test**: a new `describe` in `tests/unit/r2c-system-quality.test.ts` using the existing temp-fixture pattern (`zz-lint-fixture-tmp.tsx`, `:61-78`). (a) `className="primary-button"` fails with the message above. (b) `className="btn-primary justify-self-start"` passes. (c) `className="outline-button btn-sm"` fails on `outline-button` only. (d) A Tailwind-only `className="mt-2 flex"` passes.

A standalone grep test was considered and rejected. It would duplicate design-lint's file walk, and it would only ban one literal name, so the next invented class (`secondary-button`) would pass.

## Accessibility

This is the workspace ADR-0065 Accessibility section, cited from `docs/governance/agents/execution-plan-templates.md` §5.1. The project's own `docs/adr/0065` is a different ADR.

- **Target level**: WCAG 2.1 AA. Affected interactions are activating U1–U4 and S1–S2 by pointer and keyboard.
- **Role and name (4.1.2)**: unchanged. Every element stays a native `<button>` with its existing visible text label. There are no icon-only buttons, so rule 4's `aria-label` requirement does not apply.
- **Focus visible (2.4.7)**: the global `:focus-visible` outline (`styles.css:319-322`) applies. The engineer confirms in the browser that `.btn-primary`'s `--primary` background does not hide the `--accent` outline. The 2px offset keeps the ring outside the fill.
- **Contrast (1.4.3, 1.4.11)**: `--primary` / `--primary-fg` and the ghost tokens are the existing AA-tuned pair used by 49 `btn-primary` and 521 `btn-ghost` uses. No new colour and no hex values, so `design:lint` stays clean.
- **Disabled state (1.4.1)**: disabled is shown by opacity, the `not-allowed` cursor and the native `disabled` attribute (announced as "dimmed/unavailable"). U2, U3 and S1 also swap their label text while running, so the state is never colour-only.
- **Target size (2.5.8 AA, Onyx R2-C)**: `.btn-primary` has `min-height: 2.25rem` (36px ≥ 24px AA minimum). `.btn-sm` on S2 is the existing table/inline size used site-wide.
- **Keyboard (2.1.1)**: native buttons, so Enter and Space activate them. U4 still submits the form on Enter from a text field, because `type="submit"` is kept (D3).
- **Verification method**: (1) `bun run design:lint`, including new rule 8; (2) the Preview Verification steps below, including a Tab-key pass and an accessibility-tree snapshot for each touched button (role `button`, name equal to the visible label, `disabled` where applicable); (3) an axe-core pass over the three screens using the `accessibility-audit` skill rules, with zero new violations attributable to the touched nodes.

## Preview Verification

Workspace ADR-0070 (Preview Verification note): a UI change is not done until it has been seen rendered.

- **Path**: the dev server on port 7748 (never the production port 7749), driven with the Playwright browser tools (`mcp__plugin_playwright_playwright__browser_*`), or the openchrome tools if Playwright is unavailable. Log in as a **non-viewer project member**: U1–U3 render only when `canAct`.
- **Breakpoints (2)**: desktop 1280×800 and mobile 375×812.
- **Per screen, at each breakpoint:**
  1. **`/projects/{id}/proxy-chain`.** Section ③: the "Calibrate" button is filled primary (`--primary` background, `--primary-fg` text, rounded) and sits next to its hint. At 375px the row wraps without overflow. Section ②: open the link form with the ghost toggle. "Create link" is filled primary, starts at the left edge and does not stretch to full width. Only one filled primary appears per section.
  2. **`/projects/{id}/reports`.** "Save" is filled primary, followed by the ghost preview toggle and the edit note in the same row. At 375px it wraps cleanly and the label does not overflow.
  3. **`/projects/{id}/business-case?tab=target-costing`.** "Save gap analysis" is filled primary and left-aligned, not full width. With D4 approved: "Price draft (web search)" and, after a draft returns, each "Use this price" render as ghost buttons, never filled.
- **Keyboard focus (each screen)**: Tab through to each touched button. A visible `--accent` outline appears around it, the ring is not clipped by the parent, and it does not appear on mouse click. On the target costing tab, press Enter in a numeric input and confirm the form still submits (network capture shows one `POST …/target-costing`).
- **Disabled look (where cheap)**: on proxy-chain, click "Calibrate" and capture the dimmed, `not-allowed` state while `calibrating` is true. Writes go to the dev DB only; note the test project id in the PR.
- **Evidence to attach to the PR body**: 6 screenshots (3 screens × 2 breakpoints), one focus-ring screenshot, an accessibility-tree excerpt for the touched buttons, and the `design:lint` output showing rule 8 passing.

## Human-decision boundary

No decision surface is touched. These buttons trigger the same person-initiated writes as before (create link, run calibration, save a report draft, save a gap analysis). Nothing auto-submits or pre-confirms, and no copy changes, so no approval or PASS wording is introduced.

## Acceptance criteria

1. `grep -rn "primary-button" app/web-next/app app/web-next/components` returns nothing. The `lib/deal-overview-view.ts:21` prose comment may stay.
2. U1–U4 render `.btn-primary` through the shared `Button`. With D4 approved, S1 and S2 render `.btn-ghost` (S2 also `.btn-sm`) and `grep -rn "outline-button"` over the same paths returns nothing.
3. U4 keeps `type="submit"`, and the target costing form still submits on click and on Enter.
4. U2, U3 and S1 keep their existing `disabled` expression and label swap. U1, U4 and S2 gain no `disabled` prop.
5. U4 keeps `justify-self-start`, and U1 keeps its wrapper `<div>`. Neither button stretches to full width at 1280 or 375.
6. `bun run design:lint` passes with rule 8 in place, and rule 8's fixture test fails on `primary-button` and `outline-button` and passes on defined and Tailwind-only classes.
7. `bun run lint:i18n`, `bun run typecheck:web` and `bun run test` (unit) pass. The locale files are byte-for-byte unchanged.
8. `git diff --stat` touches only the three UI files, `scripts/co-newbiz/design-lint.ts`, `tests/unit/r2c-system-quality.test.ts`, and the `/sync` pipeline files. It touches none of `db/**`, `app/web-next/app/api/**`, `components/ui.tsx`, `styles.css`, `scripts/design-lint.ts` or `locales/**`.

## Test plan

- `bun run design:lint`: run before the swap with rule 8 added, to confirm it fails on exactly the U1–U4 and S1–S2 lines. Run again after the swap to confirm it passes.
- `tests/unit/r2c-system-quality.test.ts`: the new rule 8 `describe` (cases a–d in D5). The existing rule 7 and rule 6 cases stay green.
- `bun run typecheck:web`: confirms the `Button` imports and props type-check (for example `size="sm"` and `type="submit"`).
- `bun run lint:i18n`: confirms no key churn (no keys are added or removed).
- `bun run test`: full unit suite.
- Browser: the Preview Verification steps above.

A render test per screen was considered and judged not worth it. The swap introduces no logic, and the lint rule is what stops the regression from coming back.

## Risks

| Risk | Mitigation |
|---|---|
| U4 loses `type="submit"` during the swap and the form silently stops submitting | D3 calls it out, acceptance criterion 3 tests click and Enter, and the preview checks network capture for the POST. |
| A newly styled button stretches full width in a grid parent | Keep `justify-self-start` (U4) and the wrapper `<div>` (U1). Checked in preview at both widths. |
| More than one filled primary visible in a section (ADR-0119) | Verified by reading the code: each touched section has exactly one primary candidate. S1 and S2 go to ghost, not primary. The preview step confirms it. |
| Rule 8 false positive on a future CSS-module or Tailwind-plugin class with `btn` in its name | The message steers to a fix. A class defined outside `styles.css` would need the rule extended, which is acceptable because `styles.css` is the single stylesheet today. |
| Rule 8 misses classes built in template literals or expressions | Same scope limit as rule 7, recorded as "could not verify". The current sweep found no such dynamic button class. |
| User declines D4 | Rule 8 shrinks to a `primary-button` deny-list (D4). S1 and S2 stay as a recorded follow-up. |

## Follow-ups (not in this change)

- Pending and double-submit guards for U1 (`createLink`) and U4 (`submit`). This is a behaviour change, so it needs its own design. The PR #1061 pattern in `WaccPanel.tsx` is the reference.
- Define or replace `.note-line` (3 `<p>` uses).

## Files touched

- `app/web-next/app/projects/[id]/proxy-chain/page.tsx`: U1, U2; add `Button` to the existing `components/ui.tsx` import (`:11`)
- `app/web-next/app/projects/[id]/reports/page.tsx`: U3; new import of `Button` from `../../../../components/ui.tsx`
- `app/web-next/components/business-case/TargetCostingPanel.tsx`: U4 (+ S1, S2 if D4 is approved); add `Button` to the existing `../ui.tsx` import (`:11`)
- `scripts/co-newbiz/design-lint.ts`: rule 8, version 1.6.0 (design-system-agent)
- `tests/unit/r2c-system-quality.test.ts`: rule 8 fixture test (design-system-agent)

All three UI files are already `"use client"`, so importing the client-only `ui.tsx` adds no new client boundary.

## Review notes (platform-lead)

- **Surfaces examined**: UI (the three files, `components/ui.tsx`, `styles.css`, `postcss.config.mjs`, `BusinessCaseStage.tsx` mount site) and ops tooling (`scripts/co-newbiz/design-lint.ts`, `scripts/design-lint.ts` template ownership, `package.json` scripts, `tests/unit/r2c-system-quality.test.ts`).
- **Not examined**: API and DB. Not needed, because no handler, route or schema changes. Runtime ops (Docker, 7749) are also not needed.
- **Verified by reading code**: U1–U4 and S1–S2 at the cited lines. No `.primary-button` or `.outline-button` selector in the only stylesheet. No Tailwind config. The `Button` prop pass-through and default `type`. The `.btn-primary` disabled and hover rules. The global `:focus-visible` ring. `design-lint` passes today.
- **Could not verify**: how the unstyled buttons look in each browser on the dev site (not rendered for this design). Whether the `--accent` ring has enough contrast against `--primary` in both themes (checked in preview). Dynamic `className={…}` button classes (outside rule 8's scope).
- **Needs judgement (user)**: D4 (include `outline-button`, recommended), and D5 (adding rule 8 to design-lint rather than a narrower one-name guard).
