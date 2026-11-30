import { expect, test } from "@playwright/test";

test.describe("Экран «Модель процессов»", () => {
  test("страница открывается", async ({ page }) => {
    await page.goto("/#model");
    await expect(page.locator("h1").first()).toBeVisible();
  });
});
