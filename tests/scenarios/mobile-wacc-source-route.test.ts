import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startApp, type TestApp } from "./_support/harness.ts";
import { browserAvailable, launchBrowser, loginThroughUi } from "./_support/browser.ts";
import { BROWNFIELD, seedBrownfieldDeal } from "./_support/deals.ts";
import { phoneContextOptions } from "./_support/phone.ts";
let app: TestApp;
let browser: Awaited<ReturnType<typeof launchBrowser>>;
let storage: any;
beforeAll(async () => {
  if (!browserAvailable()) return;
  app = await startApp("mobile-wacc-source-route", {
    seed: ({ dbPath, analystId }) => {
      seedBrownfieldDeal(dbPath, analystId);
    },
  });
  browser = await launchBrowser();
  const session = await loginThroughUi(browser, app, "analyst");
  storage = await session.context.storageState();
  await session.context.close();
}, 300000);
afterAll(async () => {
  await browser?.close();
  await app?.stop();
}, 30_000);
describe.skipIf(!browserAvailable())("WACC real route source controls", () => {
  for (const viewport of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 844, height: 390 },
  ])
    for (const theme of ["light", "dark"]) {
      test(`${viewport.width} ${theme}`, async () => {
        const context = await browser.newContext({
          ...phoneContextOptions(viewport),
          storageState: storage,
          locale: "ko-KR",
        });
        const page = await context.newPage();
        try {
          await page.route(`**/api/projects/${BROWNFIELD.projectId}/wacc*`, async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname !== `/api/projects/${BROWNFIELD.projectId}/wacc` || route.request().method() !== "GET")
              return route.continue();
            const response = await route.fetch();
            const body = await response.json();
            body.data.components = [
              {
                key: "risk_free_rate",
                value: 0.03,
                kind: "user",
                rationale: "isolated evidence",
                as_of: "2026-12-01",
                anchor_ref: null,
                run_id: "fixture",
              },
              {
                key: "market_risk_premium",
                value: 0.06,
                kind: "user",
                rationale: "isolated evidence 2",
                as_of: "2026-12-01",
                anchor_ref: null,
                run_id: "fixture",
              },
            ];
            body.data.derivation = { steps: [] };
            await route.fulfill({ response, json: body });
          });
          await page.goto(`${app.baseUrl}/projects/${BROWNFIELD.projectId}/wacc`);
          await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
          const targets = page.locator(".source-figure-mobile-target");
          await targets.first().waitFor({ timeout: 30000 });
          expect(await targets.count()).toBe(3);
          for (const target of await targets.all()) {
            await target.scrollIntoViewIfNeeded();
            const box = await target.boundingBox();
            expect(box?.width).toBeGreaterThanOrEqual(43.5);
            expect(box?.height).toBeGreaterThanOrEqual(43.5);
            const distinct = await target.evaluate((el) => {
              const rect = el.getBoundingClientRect(),
                cell = el.closest("td");
              if (!cell) return false;
              return Array.from(cell.parentElement!.children)
                .filter((x) => x !== cell)
                .every((x) => {
                  const b = x.getBoundingClientRect();
                  return rect.right <= b.left || rect.left >= b.right || rect.bottom <= b.top || rect.top >= b.bottom;
                });
            });
            expect(distinct).toBe(true);
            await target.tap();
            const tip = page.getByRole("tooltip");
            await tip.waitFor({ state: "visible", timeout: 5000 });
            expect(await tip.count()).toBe(1);
            const pos = await tip.boundingBox();
            expect(pos!.x).toBeGreaterThanOrEqual(-1);
            expect(pos!.x + pos!.width).toBeLessThanOrEqual(viewport.width + 1);
            await page.touchscreen.tap(1, 1);
            expect(await tip.count()).toBe(0);
          }
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
          ).toBe(true);
        } finally {
          await context.close();
        }
      }, 90000);
    }
});
