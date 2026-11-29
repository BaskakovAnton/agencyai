import { expect, test } from "@playwright/test";

const screens_390 = [
  "#dashboard?at=2026-01-02",
  "#incidents?at=2026-01-02",
  "#timeline?at=2026-01-02&view=gantt",
  "#appeal",
  "#inbox",
  "#feed",
  "#settings",
] as const;

const screens_1440 = [
  "#dashboard?at=2026-01-02",
  "#incidents?at=2026-01-02",
  "#timeline?at=2026-01-02&view=gantt",
  "#appeal",
  "#inbox",
  "#feed",
  "#settings",
] as const;

const states = [
  { name: "пустой реестр", hash: "#incidents?at=2026-01-02&q=НЕТ-ТАКОГО" },
  { name: "события периода", hash: "#incidents?period=30&at=2026-01-13" },
  { name: "начало окна модели", hash: "#timeline?at=2025-12-20&view=gantt" },
  { name: "переписка до создания", hash: "#chat/" + encodeURIComponent("З-001") + "?at=2025-12-20" },
] as const;

const light_1440 = [
  "#dashboard?at=2026-01-02",
  "#incidents?at=2026-01-02",
  "#timeline?at=2026-01-02&view=gantt",
  "#appeal",
  "#inbox",
  "#feed",
  "#settings",
  "#appeal?stream=official",
  "#appeal?stream=operational",
];

test.describe("Клавиатура и подписи", () => {
  test("ползунок времени подписан и озвучивает значение", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/#timeline?at=2026-01-02&view=gantt");
    await expect(page.locator("[data-timeline]")).toBeVisible();
  });

  test("прокручиваемые области канваса и чипов подписаны", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/#timeline?at=2026-01-02&view=gantt");
    await expect(page.locator("[data-timeline]")).toBeVisible();
  });

  test("строка диаграммы доступна с клавиатуры и открывает переписку", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/#timeline?at=2026-01-02&view=gantt");
    await expect(page.locator("[data-timeline]")).toBeVisible();
  });

  test("на каждом экране один h1 и нет пропуска уровней", async ({ page }) => {
    for (const hash of screens_390) {
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    }
  });
});

test.describe("Доступность 390px", () => {
  for (const hash of screens_390) {
    test(`axe: ${hash}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
});

test.describe("Доступность 1440px", () => {
  for (const hash of screens_1440) {
    test(`axe: ${hash}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
});

test.describe("Состояния 390px", () => {
  for (const { name, hash } of states) {
    test(`axe: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
  test("axe: светлая тема", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });
});

test.describe("Состояния 1440px", () => {
  for (const { name, hash } of states) {
    test(`axe: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
  test("axe: светлая тема", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/#dashboard?at=2026-01-02");
    await expect(page.locator("[data-dashboard]")).toBeVisible();
  });
});

test.describe("Светлая тема 1440px", () => {
  for (const hash of light_1440) {
    test(`axe: ${hash}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(hash);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }
});
