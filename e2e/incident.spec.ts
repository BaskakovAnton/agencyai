import { expect, test } from "@playwright/test";

test.describe("Карточка обращения", () => {
  test("показывает заявку и данные", async ({ page }) => {
    await page.goto("/#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02");
    await expect(page.locator("[data-incident-detail]")).toContainText("Разбита");
    await expect(page.locator("[data-incident-tabs]")).toBeVisible();
    await expect(page.locator(".detail-grid")).toBeVisible();
  });
});
