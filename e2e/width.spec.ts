import { expect, test } from "@playwright/test";
import { MARKERS, NARROW_WIDTHS, horizontalOverflow, openScreen } from "./helpers.ts";

test.describe("Ширина: страница не растёт по горизонтали", () => {
  for (const route of ["#dashboard", "#inbox", "#report", "#appeal", "#settings", "#timeline"]) {
    test(route + " на узких экранах", async ({ page }) => {
      await page.goto("/" + route);
      await expect(page.locator("[data-app]")).toBeVisible();
      for (const width of NARROW_WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(120);
        expect(await horizontalOverflow(page), "документ на " + width + "px").toBeLessThanOrEqual(1);
        // отдельно шапка: именно она ломается, когда в неё добавляют элементы
        const topbar = await page.evaluate(() => {
          const bar = document.querySelector("[data-topbar]") as HTMLElement | null;
          return bar === null ? 0 : bar.scrollWidth - bar.clientWidth;
        });
        expect(topbar, "шапка на " + width + "px").toBeLessThanOrEqual(1);
      }
    });
  }

  test("данные загружаются до проверок: экран входящих и отчёта", async ({ page }) => {
    await openScreen(page, "#inbox", MARKERS.inbox);
    await expect(page.locator("[data-inbox-row]").first()).toBeVisible();
    await openScreen(page, "#report", MARKERS.report);
    await expect(page.locator(".report-card").first()).toBeVisible();
  });
});
