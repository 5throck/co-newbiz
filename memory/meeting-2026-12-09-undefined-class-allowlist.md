# Meeting 2026-12-09: undefined-class allowlist (rule 9)

- Date: 2026-12-09
- Topic: accept the design-lint rule 9 allowlist entries `grid2e`, `form-grid`, `tab-nav-item` as satisfying acceptance criterion 1 of `docs/designs/2026-12-09-undefined-class-cleanup-design.md`?
- Chair: PM (facilitates, votes nothing). Sittings: 1. Turns used: 8 of 12 (2 rounds, 4 seats).
- Form: turn-based dialogue (ADR-0204); seats answered in parallel within a round.

## Issue 1/1: accept the allowlist (A), split into a layout PR (B), or accept with expiry (C)?

Attendees: Design System Agent, Frontend Engineer, UX Designer, Risk Officer (dissent seat).
Not participating: all other agents.

### Key exchanges (verbatim excerpts)

- Design System Agent (R1): "These are real layout intents that currently render as nothing. An allowlist entry hides them from the sweep, but the pages stay unstyled."
- Frontend Engineer (R1): "So the allowlist hides three real layout gaps, and criterion 1 is only met on paper."
- UX Designer (R1): "An allowlist says 'known gap' in the linter, but users still see broken layouts."
- Risk Officer (R1): "Accepting the allowlist does not meet criterion 1. It redefines it. ... The design's own D6 rejected exactly this: 'a baseline or allowlist... rots and lets the cleanup stall.'"
- Frontend Engineer (R2): "`pat-form-grid` is not a replacement. ... `form-grid` becomes `flex flex-wrap items-end gap-3` using existing utilities ... I move C to B."
- UX Designer (R2): "`grid2e` ... `repeat(2, minmax(0, 1fr))` with `gap: var(--space-3)`, collapsing to one column at 900px or below. ... `tab-nav-item`: Delete it. `.tab-nav button` already styles the buttons (styles.css:1793)."
- Design System Agent (R2): "Ruling: B. The allowlist shrinks to the Tailwind markers only."

### Facts established
- Live uses: `grid2e` x3 (comp-parity:116, risk-heatmap:127, permits:100), `form-grid` x1 (debt/page.tsx:243), `tab-nav-item` x1 (TabNav.tsx:55). No CSS rule exists for any of them.
- `CLASS_ALLOWLIST` (design-lint.ts:118-127) matches by token name globally, with no owner and no expiry.
- PM check: TabNav.tsx:55 is a `<button>`, not a link. The Design System Agent's R2 statement that it is "a link or other element" is incorrect.

### Consensus proposal (chair)
Option B: keep the design `approved`, remove the three tokens from the allowlist via one small layout PR, then mark `implemented`.

### Outcome and tally
- B: 4 (Design System Agent, UX Designer, Frontend Engineer after moving from C, Risk Officer with a condition).
- A: 0. C: 0 (Frontend Engineer withdrew; Risk Officer accepts C only as the fallback below).
- Reservations are recorded below.

### Per-seat recommendation
- Design System Agent: B. Expiry-enforced per-file allowlist is feasible (about 20 lines, `Map<token,{files,expires,owner}>`) but only as a fallback and needs an ADR note because D6 rejected allowlists.
- Frontend Engineer: B. `form-grid` -> `flex flex-wrap items-end gap-3` and `tab-nav-item` can ship in a small PR with screenshots; `grid2e` is the only open decision.
- UX Designer: B. Mappings: `grid2e` two-column grid (`minmax(0,1fr)`, `--space-3`, one column at 900px or below); `form-grid` flex row; `tab-nav-item` delete.
- Risk Officer: B with one condition.

### Dissent (verbatim)
- Risk Officer (R2): "B's costs are real. Five pages change visually. design:lint is static, so it catches tokens but not overflow or wrapping. A 'small' layout PR tends to grow. And if the fix only half-lands, the design stays approved over a known gap with no expiry date. ... B is worse than C when the PR merges without a browser check and breaks a page that works today. ... Position: B, with one condition. The PR must attach before and after screenshots of all 5 pages on dev 7748, and the diff must touch only those pages. If not, fall back to C."
- UX Designer (R2): "I haven't screenshotted the current pages, so I can't say how they render today."
- Open question to Design System Agent (Risk Officer, R2), unanswered: "can lint fail a build on an expired inline marker? If not, the marker is just a comment."

## Open items
1. Layout PR (owner: frontend-engineer, after user approval): implement the three mappings above; before/after screenshots at 390, 900 and 1280px in both themes for the grid2e pages and debt (UX Designer); diff limited to those pages (Risk Officer condition).
2. Verify design-lint rule 7 behavior when `tab-nav-item` is deleted from the `<button>` at TabNav.tsx:55 (Frontend Engineer said it would flag a bare button; UX Designer says `.tab-nav button` styling makes the class unnecessary). Owner: design-system-agent.
3. Verify the screenshot condition is achievable: the shared browser session is logged in as the user's own account (read-only use only), so the verification path must be agreed with the user.

## Proposed recommendation (PROPOSAL for the user's approval, not a decision)
Do not accept the allowlist. Keep the design `approved`, open one small layout PR for the three tokens with the screenshot condition, then move the design to `implemented`. Fallback only if the screenshot condition cannot be met: option C with a per-file, expiry-enforced allowlist and an ADR note.

## Appendix A: turn transcript (condensed order)
1. R1 Design System Agent: B; 5 live uses; asks UX for one layout decision per token.
2. R1 Frontend Engineer: C (approved until user confirms); asks whether an expiry marker can be enforced.
3. R1 UX Designer: B; asks whether `pat-*` patterns can replace `form-grid`/`grid2e`.
4. R1 Risk Officer: B (C only with file-scoped allowlist and lint-enforced fail-by date); asks whether `form-grid` and `tab-nav-item` can ship small.
5. R2 Frontend Engineer: answers both; concedes to B.
6. R2 Design System Agent: expiry allowlist feasible as fallback; B; (contains the TabNav element error noted above).
7. R2 UX Designer: concrete layouts per token; screenshot matrix.
8. R2 Risk Officer: B with screenshot-and-scope condition.

## Appendix B: interrupted attempts
None.
