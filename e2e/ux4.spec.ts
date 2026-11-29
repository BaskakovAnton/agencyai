import { expect, test } from "@playwright/test";
test.describe("UX-4: Карточка обращения", () => {
  test("карточка открывается", async ({ page }) => {
    await page.goto("/#incident/З-015?at=2026-01-02");
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
  });
});
