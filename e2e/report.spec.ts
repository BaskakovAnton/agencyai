import { expect, test } from "@playwright/test";

test.describe("Отчёт по обращениям", () => {
  test("сводка, каналы и контроль сроков на месте", async ({ page }) => {
    await page.goto("/#report");
    // Данные приходят файлом: ждём загруженные карточки, а не состояние загрузки.
    await expect(page.locator("[data-report-cards]")).toBeVisible();
    await expect(page.locator("[data-report]")).toBeVisible();
    expect(await page.locator(".report-card").count()).toBeGreaterThanOrEqual(6);
    const text = await page.locator("[data-report]").innerText();
    expect(text).toContain("Просрочено");
    expect(text).toContain("Контроль сроков");
    expect(text).toContain("ВКонтакте");
    expect(text).toContain("официальных");
  });

  test("смена периода меняет числа отчёта", async ({ page }) => {
    await page.goto("/#report");
    // Данные приходят файлом: ждём загруженные карточки, а не состояние загрузки.
    await expect(page.locator("[data-report-cards]")).toBeVisible();
    const inPeriod = page.locator(".report-card-value").nth(1);
    const january = Number(await inPeriod.innerText());
    await page.locator('[data-report-period="2025-12"]').click();
    const december = Number(await inPeriod.innerText());
    expect(december).toBeGreaterThan(january);
    await page.locator('[data-report-period="all"]').click();
    const all = Number(await inPeriod.innerText());
    expect(all).toBeGreaterThan(december);
    await expect(page.locator('[data-report-period="all"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("выгрузка CSV скачивается файлом", async ({ page }) => {
    await page.goto("/#report");
    // Данные приходят файлом: ждём загруженные карточки, а не состояние загрузки.
    await expect(page.locator("[data-report-cards]")).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("[data-report-csv]").click(),
    ]);
    expect(download.suggestedFilename()).toContain("appeals-report");
  });

  test("напоминания и эскалация: получатель и причина", async ({ page }) => {
    await page.goto("/#report");
    // Данные приходят файлом: ждём загруженные карточки, а не состояние загрузки.
    await expect(page.locator("[data-report-cards]")).toBeVisible();
    const block = page.locator("[data-report-reminders-block]");
    await expect(block).toBeVisible();
    await expect(block).toContainText("Напоминания и эскалация");
    await expect(block).toContainText("72 часов");
    const first = block.locator("[data-report-reminder]").first();
    await expect(first).toContainText("эскалация");
    await expect(first).toContainText("Руководитель");
    await expect(first).toContainText("Просрочено");
  });

  test("отчёт открывается из навигации", async ({ page }) => {
    await page.goto("/#dashboard");
    await page.locator('[data-nav="report"]').click();
    await expect(page.locator("h1.page-title")).toContainText("Отчёт");
    await expect(page.locator("[data-report]")).toBeVisible();
  });
});
