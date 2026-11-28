import { chromium } from "@playwright/test";

/** Проверка опубликованного демо на GitHub Pages: ждём пересборку и проверяем оба экрана. */
const base = process.env.LIVE_BASE ?? "https://baskakovanton.github.io/agencyai/demo/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const problems: string[] = [];

/** Ждём, пока Pages пересоберётся и отдаст новый бандл: опрашиваем с обходом кэша. */
const waitFor = async (hash: string, selector: string, timeoutMs = 240_000): Promise<boolean> => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      await page.goto(base + "?v=" + Date.now() + hash, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(selector, { timeout: 10_000 });
      return true;
    } catch {
      await page.waitForTimeout(8000);
    }
  }
  return false;
};

// Новый бандл узнаём по экрану формы обращения: он появился последним, значит публикация дошла.
const ready = await waitFor("#appeal", "[data-appeal-chooser]");
if (!ready) problems.push("новый бандл (форма обращения) не появился на Pages за отведённое время");

if (ready) {
  await page.goto(base + "?v=" + Date.now() + "#timeline?at=2026-01-02");
  await page.waitForSelector("[data-gantt]");
  const allBars = await page.locator("[data-bar]").count();
  await page.locator('[data-action="jump"][data-day="2026-01-02"]').click();
  await page.waitForTimeout(400);
  const afterBars = await page.locator("[data-bar]").count();
  if (afterBars === 0) problems.push("на 2 января не отрисовано ни одной полосы диаграммы");
  if (afterBars > allBars) problems.push("перемотка на 2 января показала больше полос, чем было: " + afterBars + " из " + allBars);
  const stats = (await page.locator("[data-stats]").innerText()).trim();
  if (!stats.includes("2 января 2026")) problems.push("подпись даты не переключилась: " + stats);

  if ((await page.locator("[data-ruler]").count()) === 0) problems.push("нет шкалы времени над диаграммой");
  if ((await page.locator("[data-ruler-hour]").count()) !== 24) problems.push("на шкале не 24 часа");
  if ((await page.locator("[data-legends]").count()) === 0) problems.push("нет легенд SLA");
  if ((await page.locator("[data-legend-sla]").count()) !== 4) problems.push("в легенде SLA не 4 фазы");
  if ((await page.locator("[data-scroll-hint]").count()) === 0) problems.push("нет подсказки про прокрутку");
  if ((await page.locator('[data-action="clear"]').count()) !== 1) problems.push("нет всегда видимого сброса фильтра");
  if ((await page.locator("[data-density-switch]").count()) === 0) problems.push("нет переключателя плотности");

  const day5 = page.locator('[data-ruler-day="2026-01-05"]');
  if ((await day5.count()) === 0) problems.push("на шкале нет дня 5 января");
  else {
    await day5.first().click();
    await page.waitForTimeout(300);
    if (!decodeURIComponent(page.url()).includes("at=2026-01-05")) problems.push("перемотка дня не обновила адрес: " + page.url());
  }

  await page.goto(base + "?v=" + Date.now() + "#timeline?at=2026-01-02&view=gantt");
  await page.waitForSelector("[data-gantt]");
  if ((await page.locator("[data-gantt]").count()) === 0) problems.push("диаграмма Ганта не отрисовалась");
  const row = page.locator('[data-row="З-015"]');
  if ((await row.count()) > 0) {
    await row.click();
    await page.waitForTimeout(400);
    if (!decodeURIComponent(page.url()).includes("#chat/З-015")) problems.push("клик по строке диаграммы не открыл переписку: " + page.url());
  } else {
    problems.push("в диаграмме нет строки З-015");
  }

  await page.goto(base + "?v=" + Date.now() + "#appeal");
  await page.waitForSelector("[data-appeal-chooser]");
  const streams = await page.locator("[data-appeal-stream]").count();
  if (streams !== 2) problems.push("в форме обращения не два потока: " + streams);
  await page.goto(base + "?v=" + Date.now() + "#appeal?stream=operational");
  await page.waitForSelector("[data-appeal-form]");
  const operational = await page.locator("[data-appeal-form]").innerText();
  if (!operational.includes("не является официальным обращением")) problems.push("оперативный поток не предупреждает о статусе сообщения");
  await page.goto(base + "?v=" + Date.now() + "#appeal?stream=official");
  await page.waitForSelector("[data-appeal-form]");
  if ((await page.locator('[name="identified"]').count()) !== 1) problems.push("в официальном потоке нет подтверждения идентификации");

  // Предпосылка политики бюджета: Pages отдаёт сжатый app.js. Проверяем, а не верим.
  const asset = await page.request.get(base + "app.js");
  const encoding = String(asset.headers()["content-encoding"] ?? "");
  if (!encoding.includes("gzip")) problems.push("живой app.js отдаётся без сжатия: " + (encoding === "" ? "нет заголовка" : encoding));
  const wireKb = Number(asset.headers()["content-length"] ?? 0) / 1024;
  if (wireKb > 0 && wireKb > 70) problems.push("сжатый app.js по сети " + Math.round(wireKb * 10) / 10 + " КБ > 70 КБ");
  console.log("  живой app.js: " + (encoding === "" ? "без сжатия" : encoding) + (wireKb > 0 ? ", по сети " + Math.round(wireKb * 10) / 10 + " КБ" : ""));

  await page.goto(base + "?v=" + Date.now() + "#report");
  await page.waitForSelector("[data-report]");
  const reportText = await page.locator("[data-report]").innerText();
  if (!reportText.includes("Просрочено") || !reportText.includes("Контроль сроков")) problems.push("в отчёте нет контроля сроков");
  const reportCards = await page.locator(".report-card").count();
  if (reportCards < 6) problems.push("в отчёте мало показателей: " + reportCards);

  await page.goto(base + "?v=" + Date.now() + "#inbox");
  await page.waitForSelector("[data-inbox-list]");
  const inboxRows = await page.locator("[data-inbox-row]").count();
  if (inboxRows < 10) problems.push("во входящих мало записей: " + inboxRows);
  const inboxText = await page.locator("[data-inbox]").innerText();
  if (!inboxText.includes("Telegram") || !inboxText.includes("WhatsApp")) problems.push("во входящих нет каналов-мессенджеров");

  await page.goto(base + "?v=" + Date.now() + "#chat/З-015?at=2026-01-02");
  await page.waitForSelector("[data-phone]");
  const role = ((await page.locator("[data-role-badge]").textContent()) ?? "").trim();
  if (role !== "Депутат-диспетчер") problems.push("на 2 января роль не депутат-диспетчер: " + role);
  const messages = await page.locator("[data-msg]").count();
  if (messages !== 3) problems.push("на 2 января сообщений не 3: " + messages);
  if ((await page.locator("[data-phone] input, [data-phone] textarea").count()) !== 0) {
    problems.push("в чате есть поле ввода — по ТЗ это плеер переписки");
  }
  const text = (await page.locator("[data-messages]").innerText()).trim();
  if (!text.includes("Назначаю подрядчика")) problems.push("нет реплики диспетчера на 2 января");
  if (!text.includes("Заявка передана в работу диспетчеру")) problems.push("нет системного сообщения о передаче");
  if (text.includes("Принято, выезжаю")) problems.push("на 2 января видна будущая реплика подрядчика");
  if ((await page.locator("[data-readonly]").count()) === 0) problems.push("в чате нет плашки «только чтение»");

  await page.goto(base + "?v=" + Date.now() + "#dashboard?at=2026-01-02");
  await page.waitForSelector("[data-dashboard]");
  if ((await page.locator("[data-kpi]").count()) !== 4) problems.push("на обзоре не 4 KPI");
  const total = Number(((await page.locator('[data-kpi="active"] .kpi-value').innerText()) ?? "0").trim());
  if (!(total > 0)) problems.push("на обзоре нет заявок в срезе");
  // Орг-модель (UX-3/UX-4): подразделения и ожидание подтверждения.
  if ((await page.locator("[data-department-split]").count()) === 0) problems.push("на обзоре нет разреза по подразделениям");
  if ((await page.locator("[data-department-split] [data-department]").count()) === 0) problems.push("разрез по подразделениям пуст");
  if ((await page.locator("[data-waiting-review]").count()) === 0) problems.push("на обзоре нет строки «ждут подтверждения»");
  if ((await page.locator('th:has-text("Подразделение")').count()) === 0) problems.push("в таблице внимания нет колонки «Подразделение»");
  // UX-3: период и динамика на обзоре.
  if ((await page.locator("[data-period-switch]").count()) === 0) problems.push("на обзоре нет переключателя периода");
  const rows7 = await page.locator("[data-dynamics-row]").count();
  if (rows7 !== 7) problems.push("по умолчанию период не 7 дней: строк динамики " + rows7);
  if ((await page.locator("[data-kpi-delta]").count()) < 4) problems.push("в карточках KPI нет динамики");
  if ((await page.locator("[data-period-notes]").count()) === 0) problems.push("нет пояснения ограничений расчёта");
  await page.locator('[data-period-button="30"]').click();
  await page.waitForTimeout(400);
  const rows30 = await page.locator("[data-dynamics-row]").count();
  if (rows30 !== 30) problems.push("период 30 дней не переключился: строк динамики " + rows30);
  if (!decodeURIComponent(page.url()).includes("period=30")) problems.push("период не записался в адрес: " + page.url());

  await page.goto(base + "?v=" + Date.now() + "#incidents");
  await page.waitForSelector("[data-incidents-table]");
  const rows = await page.locator("[data-incident-row]").count();
  if (rows !== 30) problems.push("в реестре обращений не 30 строк: " + rows);
  if ((await page.locator("[data-filter-view]").count()) === 0) problems.push("в реестре нет фильтра «ждут подтверждения»");

  await page.goto(base + "?v=" + Date.now() + "#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02");
  await page.waitForSelector("[data-incident-detail]");
  if ((await page.locator("[data-history-row]").count()) === 0) problems.push("в карточке обращения нет истории");
  // Подтверждение завершения и участники из орг-модели.
  if ((await page.locator("[data-org-confirmation]").count()) === 0) problems.push("в карточке нет панели подтверждения");
  if ((await page.locator("[data-org-actor]").count()) === 0) problems.push("в панели подтверждения нет выбора пользователя");
  if ((await page.locator('[data-org-action="approve"]').count()) === 0) problems.push("в панели подтверждения нет кнопки подтверждения");
  const detailFacts = (await page.locator(".detail-facts").innerText()).trim();
  if (!detailFacts.includes("Ответственное подразделение")) problems.push("в фактах карточки нет ответственного подразделения");
  if (!detailFacts.includes("Состояние подтверждения")) problems.push("в фактах карточки нет состояния подтверждения");

  await page.goto(base + "?v=" + Date.now() + "#model");
  await page.waitForSelector('[data-action="select"]');
  await page.locator('[data-action="select"]').first().click();
  await page.waitForTimeout(200);
  if ((await page.locator("[data-role-row]").count()) !== 7) problems.push("в матрице прав не 7 ролей");
  if ((await page.locator("[data-group]").count()) !== 6) problems.push("в легенде не 6 групп узлов");
}

// B2: живой сайт — бренд, тема, шесть экранов и консоль без ошибок.
const liveScreens: readonly (readonly [string, string])[] = [
  ["#dashboard?at=2026-01-02", "[data-dashboard]"],
  ["#incidents?at=2026-01-02", "[data-incidents-table]"],
  ["#incident/" + encodeURIComponent("З-015") + "?at=2026-01-02", "[data-incident-detail]"],
  ["#timeline?at=2026-01-02", "[data-timeline]"],
  ["#chat/" + encodeURIComponent("З-015") + "?at=2026-01-02", "[data-phone]"],
  ["#model", ".row"],
];
for (const [hash, selector] of liveScreens) {
  await page.goto(base + "?v=" + Date.now() + hash, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForSelector(selector, { timeout: 15_000 });
  } catch {
    problems.push("живой экран не открылся: " + hash);
  }
}
await page.goto(base + "?v=" + Date.now() + "#dashboard?at=2026-01-02", { waitUntil: "domcontentloaded" });
const liveTheme = await page.evaluate(() => document.documentElement.dataset.theme);
if (liveTheme !== "dark") problems.push("живая тема не тёмная: " + liveTheme);
const liveBrand = ((await page.locator(".brand b").textContent()) ?? "").trim();
if (liveBrand !== "ДЕПУТАТ 360°") problems.push("живой бренд не «ДЕПУТАТ 360°»: " + liveBrand);

const consoleErrors: string[] = [];
const fresh = await browser.newPage({ viewport: { width: 1440, height: 950 } });
fresh.on("pageerror", (error) => consoleErrors.push(error.message));
fresh.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
await fresh.goto(base + "?v=" + Date.now() + "#dashboard?at=2026-01-02", { waitUntil: "networkidle" });
await fresh.close();
if (consoleErrors.length > 0) problems.push("ошибки консоли на живом сайте: " + consoleErrors.slice(0, 2).join(" | "));

await browser.close();
console.log(problems.length === 0 ? "LIVE OK: " + base : "LIVE ПРОБЛЕМЫ: " + problems.join("; "));