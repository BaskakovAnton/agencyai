import { expect, test } from "@playwright/test";
import { MARKERS, openScreen } from "./helpers.ts";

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
    await expect(page.locator("[data-inbox-list]")).toBeVisible();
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
    await expect(page.locator("[data-inbox-list]")).toBeVisible();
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

test.describe("Входящие: фильтры", () => {
  test("фильтр по статусу", async ({ page }) => {
    await page.goto("/#inbox");
    await expect(page.locator("[data-inbox-list]")).toBeVisible();
    const before = await page.locator("[data-inbox-row]").count();
    await page.locator('[data-inbox-filter="status"][data-inbox-value="answered"]').click();
    const after = await page.locator("[data-inbox-row]").count();
    expect(after).toBeLessThanOrEqual(before);
    if (after === 0) await expect(page.locator("[data-empty-state]")).toBeVisible();
  });
});

test.describe("Панель действий обращения (R-U2, R-U5)", () => {
  test("руководитель берёт обращение в работу: статус строки меняется", async ({ page }) => {
    await openScreen(page, "#inbox", MARKERS.inbox);
    const row = page.locator('[data-inbox-row="ОБ-1001"]');
    await expect(row).toContainText("Новое");
    await row.locator('[data-appeal-action="take_to_work"]').click();
    await expect(page.locator("[data-inbox-action-message]")).toContainText("Готово");
    await expect(page.locator('[data-inbox-row="ОБ-1001"]')).toContainText("В работе");
    await expect(page.locator('[data-inbox-row="ОБ-1001"] [data-appeal-action="take_to_work"]')).toHaveCount(0);
  });

  test("нельзя назначить исполнителя без права назначать", async ({ page }) => {
    await openScreen(page, "#inbox", MARKERS.inbox);
    await expect(page.locator('[data-appeal-action="assign_to"]')).toHaveCount(0);
    // Чужая карточка помощнику вообще не видна (правило видимости), поэтому причину проверяем
    // на видимой, но недоступной карточке: отвечено — значит дальше без права закрытия нельзя.
    const unavailable = page.locator('[data-appeal-actions="ОБ-1013"]');
    await expect(unavailable).toContainText("уже в работе");
    await expect(unavailable.locator("[data-appeal-action]")).toHaveCount(0);
  });

  test("в историческом срезе действий нет", async ({ page }) => {
    await page.goto("/#timeline?at=2025-12-25");
    await expect(page.locator("[data-app]")).toBeVisible();
    await expect(page.locator("[data-appeal-action]")).toHaveCount(0);
    await page.goto("/#dashboard?at=2025-12-25");
    await expect(page.locator("[data-app]")).toBeVisible();
    await expect(page.locator("[data-appeal-action]")).toHaveCount(0);
  });
});


