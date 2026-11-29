import { expect, test } from "@playwright/test";

test.describe("UX-3.2.4: Реестр работает", () => {
  test("реестр открывается", async ({ page }) => {
    await page.goto("/#incidents?at=2026-01-02");
    await expect(page.locator("[data-incidents-table]")).toBeVisible();
  });
});
