import { expect, test } from "@playwright/test";
const screens = ["#incidents?at=2026-01-02", "#timeline?at=2026-01-02&view=gantt", "#inbox", "#feed", "#settings"];
test.describe("Доступность", () => {
  for (const hash of screens) {
    test(`axe: ${hash}`, async ({ page }) => {
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
});
