// Mobile phone UI (design 2026-12-10-mobile-phone-ui-design §7), PR-1 assertions only:
//   M-01 opaque drawer + legible drawer text, M-02/M-08 content gutter, and no horizontal overflow.
// Every context is a phone context (isMobile, hasTouch, DPR 3, iPhone UA; see _support/phone.ts) so the
// meta viewport and the `pointer: coarse` / `hover: none` media features are honoured, which a narrowed
// desktop window does not do. Contrast is computed from computed colours with alpha compositing, never
// from a screenshot pixel, and nothing here asserts a font-dependent metric (wrapped rows, text heights).
// The suite skips cleanly when no Chromium is available (same guard as tests/e2e-visual).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startApp, type TestApp } from "./_support/harness.ts";
import { browserAvailable, launchBrowser, loginThroughUi, visit } from "./_support/browser.ts";
import { BROWNFIELD, seedBrownfieldDeal } from "./_support/deals.ts";
import { phoneContextOptions } from "./_support/phone.ts";
import type { Browser, BrowserContext, Page } from "./_support/playwright.ts";

// ── colour helpers (pure; covered by the non-browser describe below) ──────────────────────────────

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function alphaOf(raw: string | undefined): number {
  if (raw === undefined) return 1;
  return raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
}

/** Parse a computed colour: rgb()/rgba() (comma or space syntax), color(srgb ...) and `transparent`. */
function parseColor(input: string): Rgba {
  const s = input.trim().toLowerCase();
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const legacy = s.match(/^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/);
  if (legacy) return { r: +legacy[1], g: +legacy[2], b: +legacy[3], a: alphaOf(legacy[4]) };
  const srgb = s.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+%?))?\s*\)$/);
  if (srgb) return { r: +srgb[1] * 255, g: +srgb[2] * 255, b: +srgb[3] * 255, a: alphaOf(srgb[4]) };
  throw new Error(`unsupported computed colour format: "${input}"`);
}

/** Source-over compositing of `fg` (its own alpha scaled by `extraAlpha`) onto an opaque `bg`. */
function composite(fg: Rgba, bg: Rgba, extraAlpha = 1): Rgba {
  const a = fg.a * extraAlpha;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

function relativeLuminance(c: Rgba): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

/** WCAG 2.x contrast ratio between two opaque colours. */
function contrastRatio(a: Rgba, b: Rgba): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("mobile phone scenario: contrast helper", () => {
  test("black on white is 21:1 and identical colours are 1:1", () => {
    const black = parseColor("rgb(0, 0, 0)");
    const white = parseColor("rgb(255, 255, 255)");
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
  });

  test("a 2% tint over a dark scrim fails 4.5:1 while an opaque layer passes (the M-01 failure mode)", () => {
    const scrimmedPage = parseColor("rgb(60, 62, 68)");
    const tint = parseColor("rgba(16, 22, 34, 0.02)");
    const text = parseColor("rgb(93, 101, 114)");
    const overTint = composite(tint, scrimmedPage);
    const overOpaque = parseColor("rgb(255, 255, 255)");
    expect(contrastRatio(composite(text, overTint), overTint)).toBeLessThan(4.5);
    expect(contrastRatio(composite(text, overOpaque), overOpaque)).toBeGreaterThan(4.5);
  });

  test("parses the colour formats Chromium can report", () => {
    expect(parseColor("rgba(1, 2, 3, 0.5)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parseColor("rgb(1 2 3 / 50%)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parseColor("color(srgb 1 0 0 / 0.25)")).toEqual({ r: 255, g: 0, b: 0, a: 0.25 });
    expect(parseColor("transparent").a).toBe(0);
    expect(() => parseColor("oklch(0.5 0.1 200)")).toThrow(/unsupported/);
  });
});

// ── runtime scenario ──────────────────────────────────────────────────────────────────────────────

const P = BROWNFIELD.projectId;
const ROUTES = ["/deals", "/inbox", `/projects/${P}/dd`];

interface View {
  w: number;
  h: number;
  theme: "light" | "dark";
}
const VIEWS: View[] = [
  { w: 360, h: 740, theme: "light" },
  { w: 390, h: 844, theme: "light" },
  { w: 430, h: 932, theme: "light" },
  { w: 844, h: 390, theme: "light" },
  { w: 390, h: 844, theme: "dark" },
];
const GUTTER_WIDTHS = [360, 390, 430];
const tag = (v: View) => `${v.w}x${v.h} ${v.theme}`;

let app: TestApp;
let browser: Browser;
let storageState: Awaited<ReturnType<BrowserContext["storageState"]>>;

beforeAll(async () => {
  if (!browserAvailable()) {
    console.log("Chromium unavailable: skipping the mobile phone scenario (install: bunx playwright install chromium).");
    return;
  }
  app = await startApp("mobile-phone", {
    seed: ({ dbPath, analystId }) => {
      seedBrownfieldDeal(dbPath, analystId);
    },
  });
  browser = await launchBrowser();
  const session = await loginThroughUi(browser, app, "analyst");
  storageState = await session.context.storageState();
  await session.context.close();
}, 180_000);

afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

async function phonePage(v: { w: number; h: number }): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    ...phoneContextOptions({ width: v.w, height: v.h }),
    locale: "ko-KR",
    storageState,
  });
  return { context, page: await context.newPage() };
}

/** Theme is toggled the way the app and the axe sweep do it: html[data-theme] after load. */
async function setTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
}

async function openDrawer(page: Page): Promise<void> {
  await page.locator(".topbar-icon-btn[aria-expanded]").first().tap();
  await page.waitForFunction(() => document.querySelector(".app-shell")?.getAttribute("data-sidebar-state") === "open");
  // wait for the slide-in to land inside the viewport instead of sleeping a fixed time
  await page.waitForFunction(() => (document.querySelector(".app-sidebar") as HTMLElement).getBoundingClientRect().left >= 0);
}

/**
 * Wait until no finite CSS transition or animation is running (the nav link has `transition: all 0.2s`, so a
 * colour read right after a theme switch or a drawer open can catch a mid-transition value). Infinite
 * animations (spinners, skeleton pulses) are ignored: they never settle and do not change drawer colours.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity),
    undefined,
    { timeout: 5_000 },
  );
}

/** Computed background of the drawer, read after animations settle. */
async function drawerBackground(page: Page): Promise<string> {
  await settle(page);
  return page.evaluate(() => getComputedStyle(document.querySelector(".app-sidebar")!).backgroundColor);
}

interface ColourProbe {
  color: string;
  layers: Array<{ bg: string; opacity: number }>;
  count: number;
}

/** Text colour and background layers of the `index`-th match of `selector` inside the drawer, read after animations settle. */
async function probeDrawerText(page: Page, selector: string, index: number): Promise<ColourProbe> {
  await settle(page);
  return page.evaluate(
    ([sel, idx]) => {
      const side = document.querySelector(".app-sidebar") as HTMLElement;
      const matches = [...side.querySelectorAll<HTMLElement>(sel)];
      const el = matches[idx as number];
      if (!el) return { color: "", layers: [], count: matches.length };
      // element up to (excluding) the drawer: own background and opacity of each layer
      const layers: Array<{ bg: string; opacity: number }> = [];
      for (let n: HTMLElement | null = el; n && n !== side; n = n.parentElement) {
        const cs = getComputedStyle(n);
        layers.push({ bg: cs.backgroundColor, opacity: parseFloat(cs.opacity) });
      }
      return { color: getComputedStyle(el).color, layers, count: matches.length };
    },
    [selector, index] as [string, number],
  );
}

async function waitDrawerClosed(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector(".app-shell")?.getAttribute("data-sidebar-state") === "closed");
}

// name, selector, index of the match. Two inactive nav links and two group labels, not just the first of each.
const TEXT_TARGETS: Array<[string, string, number]> = [
  ["inactive nav link #1", ".side-nav-link:not(.side-nav-link-active)", 0],
  ["inactive nav link #2", ".side-nav-link:not(.side-nav-link-active)", 1],
  ["active nav link", ".side-nav-link-active", 0],
  ["group label #1", ".sidebar-group-label", 0],
  ["group label #2", ".sidebar-group-label", 1],
  ["footer text", ".sidebar-footer", 0],
];

describe.skipIf(!browserAvailable())("mobile phone UI (PR-1) under a phone context", () => {
  test("phone context reports a coarse, hover-less pointer", async () => {
    const { context, page } = await phonePage({ w: 390, h: 844 });
    try {
      await visit(page, app, "/deals");
      const media = await page.evaluate(() => ({
        coarse: matchMedia("(pointer: coarse)").matches,
        hoverNone: matchMedia("(hover: none)").matches,
        iw: innerWidth,
      }));
      expect(media).toEqual({ coarse: true, hoverNone: true, iw: 390 });
    } finally {
      await context.close();
    }
  }, 60_000);

  for (const v of VIEWS) {
    describe(`@ ${tag(v)}`, () => {
      test("no horizontal overflow on /deals, /inbox and the DD stage", async () => {
        const { context, page } = await phonePage(v);
        const over: string[] = [];
        try {
          for (const route of ROUTES) {
            await visit(page, app, route);
            await setTheme(page, v.theme);
            const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
            if (m.sw > m.iw + 1) {
              const culprits = await page.evaluate(() =>
                [...document.querySelectorAll("body *")]
                  .map((el) => ({ tag: el.tagName.toLowerCase(), cls: typeof el.className === "string" ? el.className : "", rect: el.getBoundingClientRect() }))
                  .filter((x) => x.rect.right > window.innerWidth + 1)
                  .sort((a, b) => b.rect.right - a.rect.right)
                  .slice(0, 5)
                  .map((x) => `${x.tag}${x.cls ? `.${x.cls.trim().split(/\s+/).join(".")}` : ""} right=${Math.round(x.rect.right)} w=${Math.round(x.rect.width)}`),
              );
              over.push(`${route} (+${m.sw - m.iw}px) culprits: ${culprits.join(" | ")}`);
            }
          }
        } finally {
          await context.close();
        }
        expect(over).toEqual([]);
      }, 90_000);

      test("open drawer is opaque and its text meets 4.5:1", async () => {
        const { context, page } = await phonePage(v);
        try {
          await visit(page, app, "/deals");
          await setTheme(page, v.theme);
          await openDrawer(page);

          const drawerBg = parseColor(await drawerBackground(page));
          expect(drawerBg.a).toBe(1);

          const failures: string[] = [];
          for (const [name, selector, index] of TEXT_TARGETS) {
            const probe = await probeDrawerText(page, selector, index);
            // an absent target is a "could not verify", never a silent pass
            if (probe.count <= index) {
              failures.push(`${name}: not found in the drawer (${selector}[${index}], ${probe.count} match(es))`);
              continue;
            }
            // paint from the outermost layer inward onto the opaque drawer background
            let bg: Rgba = { ...drawerBg, a: 1 };
            let opacity = 1;
            for (const layer of [...probe.layers].reverse()) {
              bg = composite(parseColor(layer.bg), bg);
              opacity *= layer.opacity;
            }
            const fg = composite(parseColor(probe.color), bg, opacity);
            const ratio = contrastRatio(fg, bg);
            if (ratio < 4.5) failures.push(`${name}: ${ratio.toFixed(2)}:1 (${probe.color} on rgb(${bg.r.toFixed(0)}, ${bg.g.toFixed(0)}, ${bg.b.toFixed(0)}))`);
          }
          expect(failures).toEqual([]);
        } finally {
          await context.close();
        }
      }, 90_000);

      test("closed drawer is inert and hidden; open drawer is interactive", async () => {
        const { context, page } = await phonePage(v);
        try {
          await visit(page, app, "/deals");
          await setTheme(page, v.theme);
          await waitDrawerClosed(page);
          const state = () =>
            page.evaluate(() => {
              const side = document.querySelector(".app-sidebar") as HTMLElement;
              return { inert: side.inert, visibility: getComputedStyle(side).visibility };
            });
          // visibility is delayed by the slide transition, so wait for it instead of sampling once
          await page.waitForFunction(() => getComputedStyle(document.querySelector(".app-sidebar")!).visibility === "hidden", undefined, { timeout: 5_000 });
          expect(await state()).toEqual({ inert: true, visibility: "hidden" });

          await openDrawer(page);
          expect((await state()).inert).toBe(false);
        } finally {
          await context.close();
        }
      }, 90_000);

      test("Escape closes the drawer and returns focus to the menu toggle", async () => {
        const { context, page } = await phonePage(v);
        try {
          await visit(page, app, "/deals");
          await setTheme(page, v.theme);
          await openDrawer(page);
          // focus moved into the drawer, so "returns to the toggle" is a real round trip
          await page.waitForFunction(() => document.querySelector(".app-sidebar")?.contains(document.activeElement) === true, undefined, { timeout: 5_000 });
          await page.keyboard.press("Escape");
          await waitDrawerClosed(page);
          await page.waitForFunction(() => document.activeElement?.matches(".topbar-icon-btn[aria-expanded]") === true, undefined, { timeout: 5_000 });
        } finally {
          await context.close();
        }
      }, 90_000);

      test("tapping a nav link navigates and closes the drawer; Escape closes it", async () => {
        const { context, page } = await phonePage(v);
        try {
          await visit(page, app, "/deals");
          await setTheme(page, v.theme);

          await openDrawer(page);
          await page.keyboard.press("Escape");
          await waitDrawerClosed(page);

          await openDrawer(page);
          await page.locator('.app-sidebar a.side-nav-link[href="/inbox"]').first().tap();
          await page.waitForURL(/\/inbox/, { timeout: 15_000 });
          await waitDrawerClosed(page);
          // visibility flips after the 0.25s slide-out (transition delay), so wait for it instead of sampling once
          await page.waitForFunction(() => getComputedStyle(document.querySelector(".app-sidebar")!).visibility === "hidden", undefined, { timeout: 5_000 });
        } finally {
          await context.close();
        }
      }, 90_000);
    });
  }

  // The two p-6 project pages put the Tailwind `p-6` utility on their own <main>; the unlayered gutter
  // rule must still win there. Wide-phone padding differs per page: base main 2.5rem, p-6 1.5rem.
  const GUTTER_ROUTES: Array<{ route: string; widePaddingRem: number }> = [
    { route: "/deals", widePaddingRem: 2.5 },
    { route: `/projects/${P}/dd`, widePaddingRem: 2.5 },
    { route: `/projects/${P}`, widePaddingRem: 1.5 },
    { route: `/projects/${P}/process`, widePaddingRem: 1.5 },
  ];

  async function measureMain(page: Page) {
    return page.evaluate(() => {
      const main = document.querySelector(".app-content main") as HTMLElement;
      const cs = getComputedStyle(main);
      const px = (v: string) => parseFloat(v) || 0;
      const rect = main.getBoundingClientRect();
      return {
        padL: cs.paddingLeft,
        padR: cs.paddingRight,
        padLpx: px(cs.paddingLeft),
        padRpx: px(cs.paddingRight),
        content: rect.width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth),
        iw: window.innerWidth,
        root: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
  }

  for (const w of GUTTER_WIDTHS) {
    for (const { route } of GUTTER_ROUTES) {
      test(`main has no side padding and fills viewport minus 32px @ ${w} on ${route}`, async () => {
        const { context, page } = await phonePage({ w, h: 800 });
        try {
          await visit(page, app, route);
          const g = await measureMain(page);
          expect(g.iw).toBe(w);
          expect(g.padL).toBe("0px");
          expect(g.padR).toBe("0px");
          expect(Math.abs(g.content - (w - 32))).toBeLessThanOrEqual(1);
        } finally {
          await context.close();
        }
      }, 60_000);
    }
  }

  for (const { route, widePaddingRem } of GUTTER_ROUTES) {
    test(`main keeps ${widePaddingRem}rem side padding at 700px wide on ${route} (iPad-portrait band is unchanged)`, async () => {
      const { context, page } = await phonePage({ w: 700, h: 900 });
      try {
        await visit(page, app, route);
        const g = await measureMain(page);
        expect(g.padLpx).toBeCloseTo(widePaddingRem * g.root, 1);
        expect(g.padRpx).toBeCloseTo(widePaddingRem * g.root, 1);
      } finally {
        await context.close();
      }
    }, 60_000);
  }
});
