---
title: "A mobile tap opens the source tooltip through hover AND a click pin, and the hover half dies ~20ms later"
author: SungHyuk
date: 2026-12-14
branch: main
id: l-00e16ac2
scope: repo
status: active
src: agent
touches:
  - tests/scenarios/mobile-wacc-source-route.test.ts
---

## Decided
- A tap on `.source-figure-mobile-target` (SourceTooltip) opens the popover twice over: `onMouseEnter` sets `open`, then the synthesized `click` toggles `pinned`. The same gesture emits `mouseleave` + `blur` 15-30 ms AFTER the click, so the popover's presence rests on exactly one synthesized click. Measured by tracing pointer/touch/mouse/click on the real route, not inferred.
- `tests/scenarios/mobile-wacc-source-route.test.ts` therefore waits on the tapped control's own state: `aria-expanded` (the component renders `shown` there) plus the popover it names in `aria-describedby`, never on `getByRole("tooltip")` with a fixed deadline. The dismissal assertion awaits `aria-expanded="false"` instead of an immediate `count() === 0`.
- Load the page with `waitUntil: "networkidle"` before tapping, as the sibling `mobile-touch-*` suites do: the WACC panel fetches `wacc`/`suggestions`/`targets` client-side, so a tap can otherwise land mid-cascade.

## Tried and ruled out
- Blaming CPU load: 190 instrumented taps under 10-way CPU starvation and 11 runs under 9-way scenario concurrency never dropped a click or failed to open the popover (visible in 50-150 ms). The CI timeout did not reproduce locally, so "the app is slow" is not the explanation.
- Dropped-click / long-press theory: a touch with a 900 ms start-to-end gap still produces `click` and `mouseenter`, so Chromium's tap recognizer is not the culprit.
- Hydration theory: the three `.source-figure-mobile-target` buttons only exist after the panel's client fetch resolves, so hydration is finished before any tap.

## Watch out
- `mobile-source-touch.test.ts` and `mobile-phone-pr5.test.ts` still assert `getByRole("tooltip").count()` immediately after `tap()` (no wait at all). They run against a self-contained fixture, so they are a latent, not an observed, flake.
- `git worktree add -b <branch> origin/main` sets the new branch's upstream to `origin/main`; unset it (`git branch --unset-upstream`) before syncing so an accidental bare `git push` cannot target main.
