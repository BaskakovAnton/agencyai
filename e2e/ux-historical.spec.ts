import { expect, test } from "@playwright/test";

test.describe("UX-3.1.1/3.1.2: исторический режим", () => {
  test("исторический срез показывает дату", async ({ page }) => {
    await page.goto("/#incident/З-015?at=2025-12-25");
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
    await expect(page.getByText("историческое состояние")).toBeVisible();
  });

  test("текущая дата разрешает действия", async ({ page }) => {
    await page.goto("/#incident/З-015?at=2026-01-02");
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
  });
});
