import { expect, test } from "@playwright/test";

test.describe("Входящие: единый список каналов", () => {
  test("список показывает все каналы текстовыми бейджами", async ({ page }) => {
    await page.goto("/#inbox");
    await expect(page.locator("[data-inbox-list]")).toBeVisible();
    const rows = await page.locator("[data-inbox-row]").count();
    expect(rows).toBeGreaterThan(10);
    const text = await page.locator("[data-inbox]").innerText();
    for (const label of ["Веб-форма", "ВКонтакте", "Одноклассники", "MAX", "Telegram", "WhatsApp"]) {
      expect(text).toContain(label);
    }
    expect(text).toContain("официальных");
  });

  test("фильтр по каналу сужает список и отмечает выбор", async ({ page }) => {
    await page.goto("/#inbox");
    const before = await page.locator("[data-inbox-row]").count();
    const vk = page.locator('[data-inbox-filter="channel"][data-inbox-value="vk"]');
    await vk.click();
    await expect(vk).toHaveAttribute("aria-pressed", "true");
    const after = await page.locator("[data-inbox-row]").count();
    expect(after).toBeLessThan(before);
    expect(after).toBeGreaterThan(0);
    expect(await page.locator("[data-inbox-list]").innerText()).toContain("ВКонтакте");
  });

  test("комбинация фильтров может дать пустую выборку с объяснением", async ({ page }) => {
    await page.goto("/#inbox");
    await page.locator('[data-inbox-filter="stream"][data-inbox-value="official"]').click();
    expect(await page.locator("[data-inbox-row]").count()).toBeGreaterThan(0);
    await page.locator('[data-inbox-filter="channel"][data-inbox-value="whatsapp"]').click();
    await expect(page.locator("[data-empty-state]")).toContainText("Ничего не найдено");
  });

  test("входящие открываются из навигации", async ({ page }) => {
    await page.goto("/#dashboard");
    await page.locator('[data-nav="inbox"]').click();
    await expect(page.locator(".page-title")).toContainText("Входящие");
    await expect(page.locator("[data-inbox-list]")).toBeVisible();
  });
});
