/**
 * Заглушка приёма обращений: маршрутизация и запуск.
 * Контракты — docs/specifications/omnichannel-appeals-legal-technical.md, обработчики — scripts/api-handlers.ts.
 * Хранилище в памяти: БД, брокер и объектное хранилище заменены, чтобы проверять контракты.
 */
import { CHANNEL_TITLES, createIntakeStore, listAppeals, setStatus, type AppealStatus, type AppealStream, type ChannelId, type IntakeStore } from "../src/core/intake.ts";
import { createOutbox, dueItems, markSent, outboxStats, type Outbox } from "../src/core/outbox.ts";
import { formAppeal, ingest, json, readJson, sendReply } from "./api-handlers.ts";

export { CHANNEL_SECRETS } from "./api-handlers.ts";

/** Единая точка входа: её же используют тесты, без сокетов. */
export const handleRequest = async (
  request: Request,
  store: IntakeStore = createIntakeStore(),
  outbox: Outbox = createOutbox(),
): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "POST" && path === "/api/appeals") return formAppeal(request, store, null);
  if (request.method === "POST" && path === "/api/appeals/official") return formAppeal(request, store, "official");
  if (request.method === "POST" && path.startsWith("/ingest/")) {
    const channel = path.slice("/ingest/".length) as ChannelId;
    if (!(channel in CHANNEL_TITLES)) return json({ error: "Неизвестный канал." }, 404);
    return ingest(request, store, channel);
  }
  if (request.method === "POST" && path.endsWith("/reply")) {
    return sendReply(request, store, outbox, decodeURIComponent(path.slice("/api/appeals/".length, -"/reply".length)));
  }
  if (path.startsWith("/api/appeals/") && path.endsWith("/status") && request.method === "POST") {
    const number = decodeURIComponent(path.slice("/api/appeals/".length, -"/status".length));
    const body = await readJson(request);
    if (body === null) return json({ error: "Ожидается JSON." }, 400);
    const result = setStatus(store, number, String(body.status ?? "new") as AppealStatus, String(body.assignee ?? ""));
    if (!result.ok) return json({ error: "Обращение не найдено." }, 404);
    return json({ publicNumber: number, status: result.appeal?.status ?? "", assignee: result.appeal?.assignee ?? "" });
  }
  if (request.method === "GET" && path === "/api/outbox") return json({ ...outboxStats(outbox), items: outbox.items });
  if (request.method === "POST" && path === "/api/outbox/process") {
    const now = new Date().toISOString();
    let sent = 0;
    for (const item of dueItems(outbox, now)) { markSent(outbox, item.id, now); sent += 1; }
    return json({ sent, stats: outboxStats(outbox) });
  }
  if (request.method === "GET" && path.startsWith("/api/appeals/")) {
    const number = decodeURIComponent(path.slice("/api/appeals/".length));
    const found = store.appeals.find((appeal) => appeal.publicNumber === number);
    return found === undefined ? json({ error: "Обращение не найдено." }, 404) : json(found);
  }
  if (request.method === "GET" && path === "/api/appeals") {
    const items = listAppeals(store, {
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
  const port = Number(process.env.PORT ?? 4400);
  Bun.serve({ port, fetch: (request: Request) => handleRequest(request, store, outbox) });
  console.log("приём обращений: http://127.0.0.1:" + port + "/api/appeals");
}
