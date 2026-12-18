# Source-domain registry ID cell as plain text (design 2026-12-18)

- **Status**: implemented
- **Date**: 2026-12-18
- **Scope**: `/admin/source-domains` registry list ID column (`app/web-next/components/admin/SourceDomainsSection.tsx`)

## Context

The owner requested that the `/admin/source-domains` registry list show each source-domain ID as
plain non-interactive text instead of the shared clickable `IdCell` control. `IdCell` renders the
truncated ID plus a copy button for IDs longer than 10 characters; the registry table should keep
the short visible ID and the full-value tooltip, without offering a copy action.

## Decision

- Render the registry list ID cell as a plain `<code>` element with the same truncation rule
  (`id.length > 10 ? id.slice(0, 8) + "…" : id`) and the full ID in `title={item.id}`; use the
  section's existing `font-mono`, small caption and muted text classes. Remove the `IdCell`
  import from `SourceDomainsSection.tsx`.
- Leave the shared `IdCell` component in `components/admin/console/admin-ui.tsx` and its use on
  other admin tables unchanged.

## Accessibility and preview verification

- **Accessibility**: the cell is static text; no keyboard interaction is lost because the copy
  button was the only interactive element in the previous cell, and the full ID remains
  available in the `title` tooltip. There is no new focusable control and no ARIA role change.
- **Preview verification** (ADR-0065 / ADR-0070): no visual preview is required for this
  text-only cell change — verification is the source-text unit test in
  `tests/unit/admin-source-domains-ui.test.ts` plus TypeScript type-checking (`bun run
  typecheck:web`, i.e. `tsc --noEmit` in `app/web-next`). No layout change beyond removing the
  copy button and its horizontal space.

## Tests

`tests/unit/admin-source-domains-ui.test.ts` asserts the section no longer contains `IdCell` or
`navigator.clipboard`, and that the registry list ID cell renders `<code>` with `title={item.id}`
and no `<button>` or `<a>` element.
