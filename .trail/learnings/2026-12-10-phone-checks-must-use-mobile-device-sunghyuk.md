---
title: "Phone checks must use mobile device emulation, not a narrowed desktop window"
author: SungHyuk
date: 2026-12-10
branch: feat/mobile-phone-ui
cost: { minutes: 20, tokens: 331862 }
id: l-08fe49a1
scope: repo
status: active
src: agent
touches:
  - app/web-next/app/styles.css
---

## Decided
- Phone-width tests use a mobile context (isMobile, hasTouch, deviceScaleFactor 3, iPhone user agent) so the meta viewport and the coarse-pointer and no-hover media features apply. The earlier 390px sweeps used a narrowed desktop window and found no horizontal overflow, while the real phone defects were an unreadable light-theme drawer (about 1.1:1), a 248px content column at 360px, a wrapping topbar that hid the sticky stepper, 13px form controls (iOS zooms on focus) and many targets under 44px.
- The phone gutter rule (.app-content main with zero side padding at 640px and below) is an unlayered media block placed after the layers, because Tailwind utilities sit in a later layer than the components layer and the project overview and process pages put p-6 on their own main.

## Tried and ruled out
- Judging phone readiness from horizontal-overflow checks alone.
- A rule inside the components layer: it lost to p-6 on those two pages.
- Removing p-6 from the TSX: it would change the desktop padding.

## Watch out
- Real iOS Safari (100vh against the toolbar, focus zoom, safe areas, address-bar resize) cannot be checked here; no WebKit build is installed.
- An unlayered rule beats every layer including utilities, so keep its selector narrow.

In the code: tests/scenarios/_support/phone.ts and tests/scenarios/mobile-phone.test.ts.

In the code (gutter rule): app/web-next/app/styles.css, comment "Phone content gutter"; tests/unit/mobile-phone-css.test.ts pins it.
