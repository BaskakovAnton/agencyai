/**
 * Заглушка приёма обращений: контракты из docs/specifications/omnichannel-appeals-legal-technical.md.
 * Хранилище — в памяти: очередь, БД и объектное хранилище заменены, чтобы проверить сами контракты.
 */
import { validateAppeal, type AppealDraft } from "../src/core/appeal.ts";
import {
  CHANNEL_TITLES,
  createIntakeStore,
  listAppeals,
  receiveMessage,
  setStatus,
  type AppealStatus,
  type AppealStream,
  type ChannelId,
  type IntakeMessage,
  type IntakeStore,
} from "../src/core/intake.ts";

/** Секреты прототипа. В рабочей версии — из окружения и хранилища секретов, не из кода. */
export const CHANNEL_SECRETS = {
  telegram: "tg-secret",
  vk: "vk-secret",
  vkConfirmation: "vk-confirm-code",
  max: "max-token",
  ok: "ok-token",
  whatsapp: "wa-signature",
} as const;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const plain = (body: string, status = 200): Response =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

const accept = (store: IntakeStore, message: IntakeMessage): Response => {
  const result = receiveMessage(store, message);
  if (!result.ok) return json({ error: result.reason }, 400);
  return json({ ok: true, duplicate: result.duplicate, publicNumber: result.appeal.publicNumber }, 200);
};

const readJson = async (request: Request): Promise<Record<string, unknown> | null> => {
  try {
    const value = (await request.json()) as unknown;
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const formAppeal = async (request: Request, store: IntakeStore, forced: AppealStream | null): Promise<Response> => {
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const stream: AppealStream = forced ?? (body.stream === "official" ? "official" : "operational");
  const identifiedBy = typeof body.identifiedBy === "string" ? body.identifiedBy : "";
  const draft: AppealDraft = {
    name: String(body.name ?? ""),
    contact: String(body.contact ?? ""),
    text: String(body.text ?? ""),
    consent: body.consent === true,
    identified: identifiedBy !== "",
  };
  const issues = validateAppeal(stream, draft);
  if (issues.length > 0) return json({ issues }, 400);
  const result = receiveMessage(store, {
    channel: "form",
    externalMessageId: "form-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
    authorExternalId: draft.contact,
    text: draft.text,
    receivedAt: new Date().toISOString(),
    stream,
    citizenName: draft.name,
    contact: draft.contact,
    identifiedBy,
  });
  if (!result.ok) return json({ error: result.reason }, 400);
  return json(
    { publicNumber: result.appeal.publicNumber, stream: result.appeal.stream, dueAt: result.appeal.dueAt, status: result.appeal.status },
    201,
  );
};

const ingest = async (request: Request, store: IntakeStore, channel: ChannelId): Promise<Response> => {
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const receivedAt = new Date().toISOString();
  if (channel === "telegram") {
    if (request.headers.get("x-telegram-bot-api-secret-token") !== CHANNEL_SECRETS.telegram) {
      return json({ error: "Неверный секрет вебхука." }, 403);
    }
    const message = (body.message ?? {}) as Record<string, unknown>;
    const from = (message.from ?? {}) as Record<string, unknown>;
    return accept(store, {
      channel,
      externalMessageId: String(message.message_id ?? ""),
      authorExternalId: String(from.id ?? ""),
      text: String(message.text ?? ""),
      receivedAt,
      citizenName: String(from.first_name ?? ""),
    });
  }
  if (channel === "vk") {
    if (body.type === "confirmation") return plain(CHANNEL_SECRETS.vkConfirmation);
    if (body.secret !== CHANNEL_SECRETS.vk) return json({ error: "Неверный секрет вебхука." }, 403);
    const message = ((body.object ?? {}) as Record<string, unknown>).message as Record<string, unknown> | undefined;
    const item = message ?? {};
    return accept(store, {
      channel,
      externalMessageId: String(item.id ?? ""),
      authorExternalId: String(item.from_id ?? ""),
      text: String(item.text ?? ""),
      receivedAt,
    });
  }
  if (channel === "max") {
    if ((request.headers.get("authorization") ?? "") !== "Bearer " + CHANNEL_SECRETS.max) {
      return json({ error: "Неверный токен бота." }, 403);
    }
    const message = (body.message ?? {}) as Record<string, unknown>;
    return accept(store, {
      channel,
      externalMessageId: String(message.id ?? ""),
      authorExternalId: String(message.author ?? ""),
      text: String(message.text ?? ""),
      receivedAt,
    });
  }
  if (channel === "ok") {
    if (body.access_token !== CHANNEL_SECRETS.ok) return json({ error: "Неверный токен группы." }, 403);
    const message = (body.message ?? {}) as Record<string, unknown>;
    return accept(store, {
      channel,
      externalMessageId: String(message.id ?? ""),
      authorExternalId: String(message.from_id ?? ""),
      text: String(message.text ?? ""),
      receivedAt,
    });
  }
  // WhatsApp: в рабочей версии здесь HMAC-SHA256 от тела с app secret; в прототипе проверяем наличие подписи.
  if ((request.headers.get("x-hub-signature-256") ?? "") === "") return json({ error: "Нет подписи вебхука." }, 403);
  const entry = (body.entry as unknown[] | undefined)?.[0] as Record<string, unknown> | undefined;
  const changes = (entry?.changes as unknown[] | undefined)?.[0] as Record<string, unknown> | undefined;
  const value = (changes?.value ?? {}) as Record<string, unknown>;
  const message = ((value.messages as unknown[] | undefined)?.[0] ?? {}) as Record<string, unknown>;
  const text = (message.text ?? {}) as Record<string, unknown>;
  return accept(store, {
    channel,
    externalMessageId: String(message.id ?? ""),
    authorExternalId: String(message.from ?? ""),
    text: String(text.body ?? ""),
    receivedAt,
  });
};

/** Единая точка входа: её же используют тесты, без сокетов. */
export const handleRequest = async (request: Request, store: IntakeStore = createIntakeStore()): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "POST" && path === "/api/appeals") return formAppeal(request, store, null);
  if (request.method === "POST" && path === "/api/appeals/official") return formAppeal(request, store, "official");
  if (request.method === "POST" && path.startsWith("/ingest/")) {
    const channel = path.slice("/ingest/".length) as ChannelId;
    if (!(channel in CHANNEL_TITLES)) return json({ error: "Неизвестный канал." }, 404);
    return ingest(request, store, channel);
  }
  if (path.startsWith("/api/appeals/") && path.endsWith("/status") && request.method === "POST") {
    const number = decodeURIComponent(path.slice("/api/appeals/".length, -"/status".length));
    const body = await readJson(request);
    if (body === null) return json({ error: "Ожидается JSON." }, 400);
    const result = setStatus(store, number, String(body.status ?? "new") as AppealStatus, String(body.assignee ?? ""));
    if (!result.ok) return json({ error: "Обращение не найдено." }, 404);
    return json({ publicNumber: number, status: result.appeal?.status ?? "", assignee: result.appeal?.assignee ?? "" });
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
  const port = Number(process.env.PORT ?? 4400);
  Bun.serve({ port, fetch: (request: Request) => handleRequest(request, store) });
  console.log("приём обращений: http://127.0.0.1:" + port + "/api/appeals");
}
