/**
 * Заглушка приёма обращений: маршрутизация и запуск.
 * Контракты — docs/specifications/omnichannel-appeals-legal-technical.md.
 * Обработчики — scripts/api-handlers.ts (формы и вебхуки), доступ и журнал — scripts/api-access.ts.
 * Хранилище в памяти: БД, брокер и объектное хранилище заменены, чтобы проверять контракты.
 */
import { createAuditLog, type AuditLog } from "../src/core/audit.ts";
import { CHANNEL_TITLES, createIntakeStore, type AppealStatus, type AppealStream, type ChannelId, type IntakeStore } from "../src/core/intake.ts";
import { createRateLimiter, RATE_LIMITS, type RateLimiter } from "../src/core/guard.ts";
import { toIntakeStore } from "../src/core/inbox-shape.ts";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { createOutbox, dueItems, markSent, outboxStats, type Outbox } from "../src/core/outbox.ts";
import { appealAction, auditResponse, changeStatus, getAppeal, listVisible, operatorOf, reportResponse, sendReply } from "./api-access.ts";
import { dispatchReminders, remindersResponse } from "./api-reminders.ts";
import { downloadAttachment, scanAttachment, uploadAttachment } from "./api-attachments.ts";
import { formAppeal, ingest, json } from "./api-handlers.ts";

export { CHANNEL_SECRETS } from "./api-handlers.ts";

/** Единая точка входа: её же используют тесты, без сокетов. */
export const handleRequest = async (
  request: Request,
  store: IntakeStore = createIntakeStore(),
  outbox: Outbox = createOutbox(),
  audit: AuditLog = createAuditLog(),
  limiter: RateLimiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit),
): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  const operator = operatorOf(request);
  if (request.method === "POST" && path === "/api/appeals") return formAppeal(request, store, null, limiter);
  if (request.method === "POST" && path === "/api/appeals/official") return formAppeal(request, store, "official", limiter);
  if (request.method === "POST" && path.startsWith("/ingest/")) {
    const channel = path.slice("/ingest/".length) as ChannelId;
    if (!(channel in CHANNEL_TITLES)) return json({ error: "Неизвестный канал." }, 404);
    return ingest(request, store, channel);
  }
  if (request.method === "POST" && path.endsWith("/attachments")) {
    return uploadAttachment(request, store, decodeURIComponent(path.slice("/api/appeals/".length, -"/attachments".length)), operator, audit);
  }
  if (request.method === "POST" && path.endsWith("/scan")) {
    return scanAttachment(request, decodeURIComponent(path.slice("/api/attachments/".length, -"/scan".length)));
  }
  if (request.method === "GET" && path.startsWith("/api/attachments/")) {
    return downloadAttachment(decodeURIComponent(path.slice("/api/attachments/".length)));
  }
  if (request.method === "POST" && path.endsWith("/action")) {
    return appealAction(request, store, decodeURIComponent(path.slice("/api/appeals/".length, -"/action".length)), operator, audit);
  }
  if (request.method === "POST" && path.endsWith("/reply")) {
    return sendReply(request, store, outbox, decodeURIComponent(path.slice("/api/appeals/".length, -"/reply".length)), operator, audit);
  }
  if (request.method === "POST" && path.endsWith("/status")) {
    return changeStatus(request, store, decodeURIComponent(path.slice("/api/appeals/".length, -"/status".length)), operator, audit);
  }
  if (request.method === "GET" && path === "/api/reports/appeals") return reportResponse(store, operator, url, audit);
  if (request.method === "GET" && path === "/api/reminders") return remindersResponse(store, operator, url, audit, outbox);
  if (request.method === "POST" && path === "/api/reminders/dispatch") return dispatchReminders(store, operator, url, audit, outbox);
  if (request.method === "GET" && path === "/api/audit") return auditResponse(request, audit);
  if (request.method === "GET" && path === "/api/outbox") return json({ ...outboxStats(outbox), items: outbox.items });
  if (request.method === "POST" && path === "/api/outbox/process") {
    const at = new Date().toISOString();
    let sent = 0;
    for (const item of dueItems(outbox, at)) { markSent(outbox, item.id, at); sent += 1; }
    return json({ sent, stats: outboxStats(outbox) });
  }
  if (request.method === "GET" && path.startsWith("/api/appeals/")) {
    return getAppeal(store, decodeURIComponent(path.slice("/api/appeals/".length)), operator, audit);
  }
  if (request.method === "GET" && path === "/api/appeals") {
    const items = listVisible(store, operator, {
      channel: (url.searchParams.get("channel") ?? undefined) as ChannelId | undefined,
      stream: (url.searchParams.get("stream") ?? undefined) as AppealStream | undefined,
      status: (url.searchParams.get("status") ?? undefined) as AppealStatus | undefined,
    });
    return json({ total: items.length, items });
  }
  return json({ error: "Не найдено." }, 404);
};

if (import.meta.main) {
  // Тот же набор, что у экранов: данные API и интерфейса не расходятся (пункт 4 промта).
  const store = toIntakeStore(INBOX_APPEALS);
  const outbox = createOutbox();
  const audit = createAuditLog();
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  const port = Number(process.env.PORT ?? 4400);

  // Планировщик напоминаний: раз в 5 минут проверяет сроки и отправляет напоминания/эскалации.
  // Источник истины о рассылке — журнал доступа (действие notify, ключ kind:номер:день).
  // Планировщик не меняет ядро — использует ту же логику, что POST /api/reminders/dispatch.
  const REMINDER_INTERVAL_MS = 5 * 60 * 1000;
  const scheduleReminders = (): void => {
    try {
      const now = new Date().toISOString();
      dispatchReminders(store, { id: "system", name: "Система", role: "system" }, new URL("http://local/api/reminders/dispatch?now=" + now), audit, outbox);
    } catch {
      // Планировщик не должен ронять сервер.
    }
  };
  const interval = setInterval(scheduleReminders, REMINDER_INTERVAL_MS);
  // Первый прогон — сразу после старта.
  setTimeout(scheduleReminders, 1000);

  Bun.serve({ port, fetch: (request: Request) => handleRequest(request, store, outbox, audit, limiter) });
  console.log("приём обращений: http://127.0.0.1:" + port + "/api/appeals");
  console.log("планировщик напоминаний: каждые " + (REMINDER_INTERVAL_MS / 1000 / 60) + " мин");

  // Очистка при завершении (только для Bun — процесс всё равно умирает).
  process.on("SIGINT", () => { clearInterval(interval); process.exit(0); });
  process.on("SIGTERM", () => { clearInterval(interval); process.exit(0); });
}
