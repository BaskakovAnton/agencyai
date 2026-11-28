import { expect, test } from "@playwright/test";

test.describe("Печать карточки обращения", () => {
  test("в печати видна шапка, скрыты управляющие элементы списка", async ({ page }) => {
    await page.goto("/#inbox");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("[data-print-header]")).toBeVisible();
    await expect(page.locator("[data-print-header]")).toContainText("ДЕПУТАТ 360");
    await expect(page.locator("[data-print-header]")).toContainText(/демонстрационн/i);
    await expect(page.locator("[data-inbox-filters]")).toBeHidden();
    await expect(page.locator("[data-inbox-operators]")).toBeHidden();
    await expect(page.locator("[data-inbox-audit]")).toBeHidden();
    await expect(page.locator("[data-inbox-row]").first()).toBeVisible();
    await page.emulateMedia({ media: "screen" });
    await expect(page.locator("[data-print-header]")).toBeHidden();
  });

  test("отчёт в печати: сводка и напоминания остаются, кнопки уходят", async ({ page }) => {
    await page.goto("/#report");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("[data-print-header]")).toBeVisible();
    await expect(page.locator("[data-report-periods]")).toBeHidden();
    await expect(page.locator("[data-report-cards]")).toBeVisible();
    await expect(page.locator("[data-report-reminders-block]")).toBeVisible();
    await expect(page.locator("[data-report-overdue]")).toBeVisible();
  });
});
