import { expect, test } from "@playwright/test";

test.describe("UX-3.2.3.3: Сквозная интеграция", () => {
  test("Dashboard открывается без ошибок", async ({ page }) => {
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });
});
