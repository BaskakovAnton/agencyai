import { expect, test } from "@playwright/test";
import { NARROW_WIDTHS, horizontalOverflow, openScreen } from "./helpers.ts";

test.describe("R-U1: выбор роли в шапке", () => {
  test("активная роль видна, переключается и держится на любом экране", async ({ page }) => {
    await openScreen(page, "#dashboard", "[data-app]");
    await expect(page.locator("[data-active-role]")).toHaveText(/Депутат-диспетчер/);
    await expect(page.locator("[data-role-select]")).toHaveValue("deputy");
    await page.locator("[data-role-select]").selectOption("contractor");
    await expect(page.locator("[data-active-role]")).toHaveText("Подрядчик");
    await expect(page.locator("[data-role-select]")).toHaveValue("contractor");
    for (const route of ["#inbox", "#report", "#timeline"]) {
      await openScreen(page, route, route === "#inbox" ? "[data-inbox-list]" : "[data-app]");
      await expect(page.locator("[data-role-select]")).toHaveValue("contractor");
    }
  });

  test("выбор переживает перезагрузку и наследуется экраном модели", async ({ page }) => {
    await openScreen(page, "#dashboard", "[data-app]");
    await page.locator("[data-role-select]").selectOption("observer");
    await page.reload();
    await expect(page.locator("[data-role-select]")).toHaveValue("observer");
    await page.goto("/#settings");
    await expect(page.locator(".rolebar")).toContainText("Наблюдатель");
  });

  test("на узких экранах роль видна в списке и страница не растёт", async ({ page }) => {
    await openScreen(page, "#dashboard", "[data-app]");
    for (const width of NARROW_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(120);
      await expect(page.locator("[data-role-select]")).toBeVisible();
      expect(await horizontalOverflow(page), "документ на " + width + "px").toBeLessThanOrEqual(1);
      expect(await page.locator("[data-role-select]").inputValue()).toBe("deputy");
    }
  });

  test("права роли подписаны рядом с выбором", async ({ page }) => {
    await openScreen(page, "#dashboard", "[data-app]");
    await expect(page.locator("[data-role-rights]")).toContainText("назначать исполнителя");
    await page.locator("[data-role-select]").selectOption("observer");
    await expect(page.locator("[data-role-rights]")).toContainText("видеть все обращения");
    await expect(page.locator("[data-role-rights]")).not.toContainText("назначать");
  });

  test("в списке ровно семь ролей модели", async ({ page }) => {
    await openScreen(page, "#dashboard", "[data-app]");
    const options = await page.locator("[data-role-select] option").allInnerTexts();
    expect(options.length).toBe(7);
    for (const title of ["Житель", "Депутат-диспетчер", "Помощник", "Подрядчик", "Система", "Наблюдатель", "Аудитор"]) {
      expect(options.join(" ")).toContain(title);
    }
  });
});
