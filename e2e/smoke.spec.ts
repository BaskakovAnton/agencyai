import { expect, test } from "@playwright/test";
const screens: [string, string][] = [
  ["Обзор", "#dashboard?at=2026-01-02"],
  ["Обращения", "#incidents?at=2026-01-02"],
  ["Входящие", "#inbox"],
  ["Лента", "#feed"],
  ["Настройки", "#settings"],
  ["Хронология", "#timeline?at=2026-01-02&view=gantt"],
  ["Переписка", "#chat/" + encodeURIComponent("З-015") + "?at=2026-01-02"],
];
test.describe("Базовый прогон", () => {
  for (const [name, hash] of screens) {
    test(`открывается: ${hash}`, async ({ page }) => {
      await page.goto(hash);
      await expect(page.locator("#view")).not.toBeEmpty();
    });
  }
});
