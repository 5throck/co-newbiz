---
lang: en
date: 2026-12-20
status: approved
owner: frontend-engineer
spec: 2026-12-20-theme-bootstrap-recovery-design
---

# Theme bootstrap during React recovery

The user approved this design on 2026-12-20. The implementation is present for review and the registry records its implementation status. See DEC-20261220-01.

## Problem

The root layout's inline theme bootstrap restores `cn-theme` before paint. When React renders the script on the client during recovery, it emits a warning and does not execute the script. The theme must survive both initial rendering and client recovery.

## Design

A client component emits the existing static bootstrap only during server rendering. It returns no script in the browser and reapplies the same restore function in a layout effect after client mounting. The function accepts only `dark` and `light`; unavailable storage retains the default. The server serializes the self-contained function into the inline script, so the server bootstrap and recovery effect share their logic. The function must not capture module variables or depend on minifier-generated helpers. The existing `cn-theme` key and `data-theme` attribute remain unchanged.

React must tolerate the server-only script in the document head during hydration. Verify this behavior whenever React or Next.js changes. Serialization must also be verified in an optimized production build, not just source tests. The layout effect restores theme during client recovery; the server inline script remains necessary for the first paint.

## Verification

- Check the server-rendered script for dark, light, invalid and inaccessible storage.
- In a production browser, check the theme at the first observed animation frame and client navigation with saved dark and light preferences.
- Force a hydration mismatch and confirm recovery restores both preferences and handles blocked storage without a script warning.
- Check that streamed HTML places the bootstrap before the body and normal hydration retains the head script without a mismatch.

## Alternatives

Next `Script` with `beforeInteractive` still emits a script element and reproduced the React warning on client mount. An external async script removes the warning but can paint before its response arrives. A server theme cookie alone cannot restore existing localStorage-only preferences on their first visit.
