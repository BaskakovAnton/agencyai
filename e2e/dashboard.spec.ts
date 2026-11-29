import { expect, test } from "@playwright/test";

test.describe("Панель управления", () => {
  test("показывает счётчики", async ({ page }) => {
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.getByRole("heading", { name: "Панель управления" })).toBeVisible();
    await expect(page.locator("[data-dashboard]")).toBeVisible();
    await expect(page.locator(".dashboard-kpi")).toHaveCount(4);
  });
});
