/**
 * Обработчики заглушки приёма: формы, вебхуки каналов и ответы через очередь.
 * Вынесены из scripts/api-server.ts ради лимита строк; разбор каналов — в src/core/channels/*.
 */
import { validateAppeal, type AppealDraft } from "../src/core/appeal.ts";
import { TELEGRAM_SECRET_HEADER, buildTelegramReply, parseTelegramUpdate, verifyTelegramSecret } from "../src/core/channels/telegram.ts";
import { buildVkReply, parseVkEvent, verifyVkSecret } from "../src/core/channels/vk.ts";
import { WHATSAPP_SIGNATURE_HEADER, parseWhatsAppPayload, replyMode, verifyWhatsAppSignature } from "../src/core/channels/whatsapp.ts";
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
import { createOutbox, dueItems, enqueue, markSent, outboxStats, type Outbox, type OutboxPayload } from "../src/core/outbox.ts";

/** Секреты прототипа. В рабочей версии — из окружения и хранилища секретов, не из кода. */
export const CHANNEL_SECRETS = {
  telegram: "tg-secret",
  vk: "vk-secret",
  vkConfirmation: "vk-confirm-code",
  max: "max-token",
  ok: "ok-token",
  whatsapp: "wa-app-secret",
} as const;

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const plain = (body: string, status = 200): Response =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

const accept = (store: IntakeStore, message: IntakeMessage): Response => {
  const result = receiveMessage(store, message);
  if (!result.ok) return json({ error: result.reason }, 400);
  return json({ ok: true, duplicate: result.duplicate, publicNumber: result.appeal.publicNumber }, 200);
};

export const readJson = async (request: Request): Promise<Record<string, unknown> | null> => {
  try {
    const value = (await request.json()) as unknown;
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export const formAppeal = async (request: Request, store: IntakeStore, forced: AppealStream | null): Promise<Response> => {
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

export const ingest = async (request: Request, store: IntakeStore, channel: ChannelId): Promise<Response> => {
  const receivedAt = new Date().toISOString();
  if (channel === "telegram") {
    if (!verifyTelegramSecret(request.headers.get(TELEGRAM_SECRET_HEADER), CHANNEL_SECRETS.telegram)) {
      return json({ error: "Неверный секрет вебхука." }, 403);
    }
    const parsed = parseTelegramUpdate(await request.json().catch(() => null), receivedAt);
    return parsed.ok ? accept(store, parsed.message) : json({ error: parsed.reason }, 400);
  }
  if (channel === "vk") {
    const body = await readJson(request);
    if (body === null) return json({ error: "Ожидается JSON." }, 400);
    const event = parseVkEvent(body, receivedAt);
    if (event.kind === "confirmation") return plain(CHANNEL_SECRETS.vkConfirmation);
    if (!verifyVkSecret(body.secret, CHANNEL_SECRETS.vk)) return json({ error: "Неверный секрет вебхука." }, 403);
    return event.kind === "message" ? accept(store, event.message) : json({ error: event.reason }, 400);
  }
  if (channel === "whatsapp") {
    const raw = await request.text();
    const valid = await verifyWhatsAppSignature(raw, request.headers.get(WHATSAPP_SIGNATURE_HEADER), CHANNEL_SECRETS.whatsapp);
    if (!valid) return json({ error: "Подпись вебхука не совпала." }, 403);
    let payload: unknown = null;
    try { payload = JSON.parse(raw) as unknown; } catch { return json({ error: "Ожидается JSON." }, 400); }
    const parsed = parseWhatsAppPayload(payload, receivedAt);
    return parsed.ok ? accept(store, parsed.message) : json({ error: parsed.reason }, 400);
  }
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  if (channel === "max") {
    if ((request.headers.get("authorization") ?? "") !== "Bearer " + CHANNEL_SECRETS.max) {
      return json({ error: "Неверный токен бота." }, 403);
    }
    const message = (body.message ?? {}) as Record<string, unknown>;
    return accept(store, {
      channel, externalMessageId: String(message.id ?? ""), authorExternalId: String(message.author ?? ""),
      text: String(message.text ?? ""), receivedAt,
    });
  }
  if (body.access_token !== CHANNEL_SECRETS.ok) return json({ error: "Неверный токен группы." }, 403);
  const message = (body.message ?? {}) as Record<string, unknown>;
  return accept(store, {
    channel, externalMessageId: String(message.id ?? ""), authorExternalId: String(message.from_id ?? ""),
    text: String(message.text ?? ""), receivedAt,
  });
};

/** Ответ в канал: у WhatsApp вне 24-часового окна свободный текст запрещён — уходит шаблон. */
const replyPayload = (channel: ChannelId, peer: string, text: string, mode: "free" | "template"): OutboxPayload => {
  if (channel === "telegram") return buildTelegramReply(text);
  if (channel === "vk") return buildVkReply(peer, text);
  if (channel === "whatsapp") {
    return mode === "template"
      ? { method: "POST /messages (template)", body: JSON.stringify({ to: peer, template: "appeal_status", text }) }
      : { method: "POST /messages", body: JSON.stringify({ to: peer, type: "text", text }) };
  }
  if (channel === "max") return { method: "POST /messages", body: JSON.stringify({ text }) };
  if (channel === "ok") return { method: "messages.send", body: JSON.stringify({ text }) };
  return { method: "email", body: JSON.stringify({ to: peer, text }) };
};

export const sendReply = async (request: Request, store: IntakeStore, outbox: Outbox, number: string): Promise<Response> => {
  const appeal = store.appeals.find((item) => item.publicNumber === number);
  if (appeal === undefined) return json({ error: "Обращение не найдено." }, 404);
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const text = String(body.text ?? "").trim();
  if (text === "") return json({ error: "Пустой текст ответа." }, 400);
  const now = new Date().toISOString();
  const lastInboundAt = appeal.messages.at(-1)?.receivedAt ?? "";
  const mode = appeal.channel === "whatsapp" ? replyMode(lastInboundAt, now) : "free";
  const peer = appeal.messages.at(-1)?.authorExternalId ?? appeal.contact;
  const payload = replyPayload(appeal.channel, peer, text, mode);
  const item = enqueue(outbox, number, appeal.channel, payload, now);
  return json({ queued: true, mode, itemId: item.id, method: payload.method });
};
