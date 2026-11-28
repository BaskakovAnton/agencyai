/**
 * Telegram Bot API: проверка секрета вебхука и разбор обновления.
 * Источник: core.telegram.org/bots/api (setWebhook, secret_token) — см. отчёт по омниканальному приёму.
 */
import type { IntakeMessage } from "../intake.ts";

export const TELEGRAM_SECRET_HEADER = "x-telegram-bot-api-secret-token";

export const verifyTelegramSecret = (headerValue: string | null, expected: string): boolean =>
  expected !== "" && headerValue === expected;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export type TelegramParse =
  | { readonly ok: true; readonly message: IntakeMessage }
  | { readonly ok: false; readonly reason: string };

export const parseTelegramUpdate = (payload: unknown, receivedAt: string): TelegramParse => {
  const root = asRecord(payload);
  const message = asRecord(root?.message);
  if (message === null) return { ok: false, reason: "В обновлении нет сообщения." };
  const from = asRecord(message.from);
  const text = typeof message.text === "string" ? message.text : "";
  const id = message.message_id;
  const fromId = from?.id;
  if (typeof id !== "number" || typeof fromId !== "number" || text.trim() === "") {
    return { ok: false, reason: "Сообщение неполное: нужны message_id, from.id и текст." };
  }
  return {
    ok: true,
    message: {
      channel: "telegram",
      externalMessageId: String(id),
      authorExternalId: String(fromId),
      text,
      receivedAt,
      citizenName: typeof from?.first_name === "string" ? from.first_name : "",
    },
  };
};

/** Ответ в канал: метод и тело запроса. Отправку выполняет воркер очереди. */
export const buildTelegramReply = (text: string): { readonly method: string; readonly body: string } => ({
  method: "sendMessage",
  body: JSON.stringify({ text }),
});
