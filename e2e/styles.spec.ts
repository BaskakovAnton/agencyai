import { expect, test } from "@playwright/test";
import { MARKERS, openScreen } from "./helpers.ts";

test.describe("Стили экранов грузятся по маршруту", () => {
  test("обзор не тянет стили входящих, отчёта и формы", async ({ page }) => {
    const requested: string[] = [];
    page.on("request", (request) => {
      if (/\.css$/.test(request.url())) requested.push(request.url());
    });
    await openScreen(page, "#dashboard", "[data-app]");
    await page.waitForTimeout(300);
    expect(requested.some((url) => url.endsWith("/appeals.css"))).toBe(false);
    expect(requested.some((url) => url.endsWith("/appeal.css"))).toBe(false);
  });

  test("входящие подключают свои стили, список оформлен", async ({ page }) => {
    await openScreen(page, "#inbox", MARKERS.inbox);
    await expect(page.locator('link[data-screen-style="appeals.css"]')).toHaveCount(1);
    const display = await page.locator("[data-inbox-list]").evaluate((node) => getComputedStyle(node as HTMLElement).display);
    expect(display).toBe("grid");
  });

  test("отчёт использует ту же таблицу без второго подключения", async ({ page }) => {
    await openScreen(page, "#inbox", MARKERS.inbox);
    await openScreen(page, "#report", MARKERS.report);
    await expect(page.locator('link[data-screen-style="appeals.css"]')).toHaveCount(1);
    await expect(page.locator("[data-report]")).toBeVisible();
  });

  test("форма обращения подключает свой файл", async ({ page }) => {
    await page.goto("/#appeal");
    await expect(page.locator('link[data-screen-style="appeal.css"]')).toHaveCount(1);
    await expect(page.locator("[data-appeal-chooser]")).toBeVisible();
  });
});
