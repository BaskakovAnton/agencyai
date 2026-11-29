/**
 * Общие шаги для e2e. Экраны с ленивой загрузкой данных нельзя проверять сразу после goto:
 * тест обязан дождаться признака загруженного состояния, а не тайм-аута.
 */
import { expect, type Page } from "@playwright/test";

/** Открывает экран и ждёт признак готовности (по умолчанию — основной контейнер вида). */
export const openScreen = async (page: Page, hash: string, marker: string): Promise<void> => {
  await page.goto("/" + hash);
  await expect(page.locator(marker)).toBeVisible();
};

/** Готовые признаки для экранов с данными из файла. */
export const MARKERS = {
  inbox: "[data-inbox-list]",
  report: "[data-report-cards]",
  dashboard: "[data-dashboard], .dashboard, [data-report]",
  shell: "[data-app]",
} as const;

/** Ширины, на которых проверяется отсутствие горизонтальной прокрутки. */
export const NARROW_WIDTHS: readonly number[] = [360, 390, 430];

export const horizontalOverflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Роутер ждёт стили экрана: вид наполняется не мгновенно после перехода. */
export const waitForView = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => {
    const view = document.querySelector("#view");
    return view !== null && view.children.length > 0;
  });
};
