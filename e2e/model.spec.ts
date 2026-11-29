import { expect, test } from "@playwright/test";

test.describe("Экран «Модель процессов»", () => {
  test("матрица ролей отображается", async ({ page }) => {
    await page.goto("/#model");
    await expect(page.locator("[data-model]")).toBeVisible();
    await expect(page.locator("[data-model-matrix]")).toBeVisible();
  });

  test("есть ссылка на обращения", async ({ page }) => {
    await page.goto("/#model");
    await expect(page.locator('a[href="#inbox"]')).toBeVisible();
    await expect(page.locator('a[href="#feed"]')).toBeVisible();
  });
});
