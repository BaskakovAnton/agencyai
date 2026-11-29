import { expect, test } from "@playwright/test";

const readStored = async (page: import("@playwright/test").Page): Promise<string | null> =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("deputat360", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<string | null>((resolve) => {
      const request = db.transaction("workspace").objectStore("workspace").get("workspace-state");
      request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : null);
      request.onerror = () => resolve(null);
    });
  });

test.describe("Локальные данные (пилот A3)", () => {
  test("панель честно говорит, где лежат данные", async ({ page }) => {
    await page.goto("/#report");
    await expect(page.locator("[data-local-data]")).toBeVisible();
    await expect(page.locator("[data-local-badge]")).toContainText("сервера нет");
    await expect(page.locator("[data-local-badge]")).toContainText("ФИО жителей не сохраняются");
  });

  test("сохранение переживает перезагрузку и остаётся обезличенным", async ({ page }) => {
    await page.goto("/#report");
    await page.locator('[data-local-action="save"]').click();
    await expect(page.locator("[data-local-status]")).toContainText(/сохранено в браузере/i);
    await page.reload();
    await page.waitForSelector("[data-local-data]");
    const stored = await readStored(page);
    expect(stored).toBeTruthy();
    expect(stored).toContain('"version": 2');
    // Подпункт 1.1: снимок несёт не только обращения, но и рабочее пространство орг-модели.
    const parsed = JSON.parse(stored ?? "{}") as { workspace?: string };
    expect((parsed.workspace ?? "").length).toBeGreaterThan(2);
    expect(stored).not.toContain("Мария");
    expect(stored).toContain("ОБ-1015");
  });

  test("сохранённое состояние поднимается при следующем открытии", async ({ page }) => {
    await page.goto("/#report");
    // Начинаем с чистого состояния: так тест не зависит от того, что осталось в профиле.
    await page.locator('[data-local-action="reset"]').click();
    await expect(page.locator("[data-local-source]")).toContainText(/демонстрационный/i);
    await page.locator('[data-local-action="save"]').click();
    await expect(page.locator("[data-local-status]")).toContainText(/сохранено/i);
    await page.reload();
    await page.waitForSelector("[data-local-data]");
    await expect(page.locator("[data-local-source]")).toContainText(/сохранённое состояние/i);
    await page.locator('[data-local-action="reset"]').click();
    await expect(page.locator("[data-local-source]")).toContainText(/демонстрационный/i);
  });

  test("выгрузка JSON, импорт файла и сброс к демо", async ({ page }) => {
    await page.goto("/#report");
    await page.locator('[data-local-action="save"]').click();
    await expect(page.locator("[data-local-status]")).toContainText("Сохранено");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator('[data-local-action="export"]').click(),
    ]);
    expect(download.suggestedFilename()).toBe("deputat360-state.json");

    const incoming = {
      version: 2,
      savedAt: "2026-01-02T12:00:00.000Z",
      workspace: "",
      appeals: [
        {
          publicNumber: "ОБ-9001",
          channel: "form",
          stream: "official",
          status: "new",
          createdAt: "2026-01-02T09:00:00.000Z",
          dueAt: "2026-02-01T09:00:00.000Z",
          citizenName: "",
          subject: "Проверка импорта",
          assignee: "",
        },
      ],
    };
    await page.setInputFiles('[data-local-action="import"]', {
      name: "state.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(incoming), "utf8"),
    });
    await expect(page.locator("[data-local-status]")).toContainText("обращений 1");
    expect(await readStored(page)).toContain("ОБ-9001");

    await page.locator('[data-local-action="reset"]').click();
    await expect(page.locator("[data-local-status]")).toContainText("очищено");
    expect(await readStored(page)).toBeNull();
  });

  test("чужой файл не принимается с понятной причиной", async ({ page }) => {
    await page.goto("/#report");
    await page.setInputFiles('[data-local-action="import"]', {
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from("{не json", "utf8"),
    });
    await expect(page.locator("[data-local-status]")).toContainText("не принят");
    await expect(page.locator("[data-local-status]")).toContainText("не JSON");
  });
});
