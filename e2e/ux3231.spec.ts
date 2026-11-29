import { expect, test } from "@playwright/test";

test.describe("UX-3.2.3.1: Dashboard работает", () => {
  test("Dashboard открывается", async ({ page }) => {
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });
});
