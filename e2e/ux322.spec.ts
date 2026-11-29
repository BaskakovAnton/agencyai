import { expect, test } from "@playwright/test";

test.describe("UX-3.2.2: состояние вне окна", () => {
  test("dashboard на дате вне окна показывает корректное состояние", async ({ page }) => {
    await page.goto("/#dashboard?at=2020-01-01");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });

  test("реестр на дате вне окна", async ({ page }) => {
    await page.goto("/#incidents?at=2020-01-01");
    await expect(page.locator("[data-incidents-table]")).toBeVisible();
  });

  test("доступная дата работает как прежде", async ({ page }) => {
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });
});
