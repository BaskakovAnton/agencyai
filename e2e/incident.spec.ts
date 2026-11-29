import { expect, test } from "@playwright/test";

test.describe("Карточка обращения", () => {
  test("показывает заявку, узел, SLA и историю на выбранную дату", async ({ page }) => {
    await page.goto("/#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02");
    await expect(page.locator("h1.page-title")).toContainText("З-015");
    await expect(page.locator("[data-incident-detail]")).toContainText("Разбита дверь подъезда");
    await expect(page.locator("[data-current]")).toContainText("U6");
    await expect(page.locator("[data-sla]")).toContainText("SLA");
    await expect(page.locator("[data-history-row]")).toHaveCount(1);
    await expect(page.locator("[data-next]")).toBeVisible();
    await expect(page.locator("[data-decision-card]")).toBeVisible();
    await expect(page.locator("[data-durations]")).toBeVisible();
    await expect(page.locator("[data-duration-stage]")).toContainText("ч");
    await expect(page.locator("[data-next-norm]").first()).toContainText("срок:");
    await expect(page.locator("[data-attribution]")).toBeVisible();
    await expect(page.locator("[data-transfers]")).toBeVisible();
    await expect(page.locator("[data-transfer-department]").first()).not.toBeEmpty();
    expect(["assigned", "conflict", "incomplete", "no_data"]).toContain(await page.locator("[data-attribution]").getAttribute("data-attribution"));
    await expect(page.locator("[data-current-role]")).toContainText("Депутат-диспетчер");
  });

  test("ссылки ведут в чат и хронологию с той же датой", async ({ page }) => {
    await page.goto("/#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02");
    await page.locator('[data-links] a[href^="#chat/"]').click();
    await expect(page.locator("[data-phone]")).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-links] a[href^="#timeline"]')).toHaveCount(1);
    await page.locator('[data-links] a[href^="#timeline"]').click();
    await expect(page.locator("[data-gantt]")).toBeVisible();
  });

  test("смена даты среза пишется в адрес", async ({ page }) => {
    await page.goto("/#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02");
    await page.locator("[data-day-select]").selectOption("2026-01-03");
    await expect.poll(() => decodeURIComponent(page.url())).toContain("at=2026-01-03");
  });

  test("неизвестный id показывает сообщение и возвращает к списку", async ({ page }) => {
    await page.goto("/#incident/" + encodeURIComponent("З-999") + "?at=2026-01-02");
    await expect(page.locator("[data-incident-missing]")).toContainText("не найдена");
    await page.locator('[data-incident-missing] a[href^="#incidents"]').click();
    await expect(page.locator("[data-incidents-table]")).toBeVisible();
  });
});
