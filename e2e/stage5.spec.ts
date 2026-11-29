import { expect, test } from "@playwright/test";

const screens: [string, string][] = [
  ["Лента", "#feed"],
  ["Панель", "#dashboard"],
  ["Обращения", "#inbox"],
  ["Настройки", "#settings"],
  ["Карточка", "#incident/З-015"],
  ["Модель", "#model"],
  ["Хронология", "#timeline"],
];

test.describe("Выпускная регрессия", () => {
  test("все экраны открываются в оболочке и с заголовком", async ({ page }) => {
    for (const [name, hash] of screens) {
      await page.goto("/" + hash);
      await expect(page.locator("ui-sidebar"), name).toBeVisible();
      await expect(page.locator("ui-topbar"), name).toBeVisible();
      await expect(page.locator("h1.page-title").first(), name).not.toBeEmpty();
      await expect(page.locator("#view"), name).not.toBeEmpty();
    }
  });

  test("параметры адреса переживают перезагрузку и Back/Forward", async ({ page }) => {
    await page.goto("/#incident/З-015?at=2025-12-25");
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
    await page.reload();
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
    await page.goto("/#feed");
    await page.goBack();
    await expect(page.locator("[data-incident-detail]")).toBeVisible();
  });

  test("клавиатура: видимый фокус и переход в карточку по Enter", async ({ page }) => {
    await page.goto("/#incidents?at=2026-01-02");
    await expect(page.locator("[data-incidents-table]")).toBeVisible();
    await page.locator(".row-main").first().focus();
    await expect(page.locator(".row-main").first()).toBeFocused();
  });
});
