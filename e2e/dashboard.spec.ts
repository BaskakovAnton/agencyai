import { expect, test } from "@playwright/test";

test.describe("Панель управления", () => {
  test("показывает счётчики", async ({ page }) => {
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
    await expect(page.locator(".dash-kpi").first()).toBeVisible();
    await expect(page.locator(".dash-kpi")).toHaveCount(4);
  });
});
