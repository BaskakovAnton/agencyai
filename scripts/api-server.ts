/**
 * Заглушка приёма обращений: маршрутизация и запуск.
 * Контракты — docs/specifications/omnichannel-appeals-legal-technical.md.
 * Обработчики — scripts/api-handlers.ts (формы и вебхуки), доступ и журнал — scripts/api-access.ts.
 * Хранилище в памяти: БД, брокер и объектное хранилище заменены, чтобы проверять контракты.
 */
import { createAuditLog, type AuditLog } from "../src/core/audit.ts";
import { CHANNEL_TITLES, createIntakeStore, type AppealStatus, type AppealStream, type ChannelId, type IntakeStore } from "../src/core/intake.ts";
import { createOutbox, dueItems, markSent, outboxStats, type Outbox } from "../src/core/outbox.ts";
import { auditResponse, changeStatus, getAppeal, listVisible, operatorOf, sendReply } from "./api-access.ts";
import { formAppeal, ingest, json } from "./api-handlers.ts";

export { CHANNEL_SECRETS } from "./api-handlers.ts";

/** Единая точка входа: её же используют тесты, без сокетов. */
export const handleRequest = async (
  request: Request,
  store: IntakeStore = createIntakeStore(),
  outbox: Outbox = createOutbox(),
  audit: AuditLog = createAuditLog(),
): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  const operator = operatorOf(request);
  if (request.method === "POST" && path === "/api/appeals") return formAppeal(request, store, null);
  if (request.method === "POST" && path === "/api/appeals/official") return formAppeal(request, store, "official");
  if (request.method === "POST" && path.startsWith("/ingest/")) {
    const channel = path.slice("/ingest/".length) as ChannelId;
    if (!(channel in CHANNEL_TITLES)) return json({ error: "Неизвестный канал." }, 404);
    return ingest(request, store, channel);
  }
  if (request.method === "POST" && path.endsWith("/reply")) {
    return sendReply(request, store, outbox, decodeURIComponent(path.slice("/api/appeals/".length, -"/reply".length)), operator, audit);
  }
  if (request.method === "POST" && path.endsWith("/status")) {
    return changeStatus(request, store, decodeURIComponent(path.slice("/api/appeals/".length, -"/status".length)), operator, audit);
  }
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
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const port = Number(process.env.PORT ?? 4400);
  Bun.serve({ port, fetch: (request: Request) => handleRequest(request, store, outbox, audit) });
  console.log("приём обращений: http://127.0.0.1:" + port + "/api/appeals");
}
