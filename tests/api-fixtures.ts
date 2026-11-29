/**
 * Общие помощники тестов API: те же имена, что раньше жили в одном файле.
 * Файл не является тестом (нет суффикса .test) и не собирается как проверка.
 */
import { createIntakeStore, receiveMessage, setStatus } from "../src/core/intake.ts";
import { createOutbox } from "../src/core/outbox.ts";
import { createAuditLog } from "../src/core/audit.ts";
import { CAPTCHA_AFTER, createRateLimiter, RATE_LIMITS } from "../src/core/guard.ts";
import { signWhatsAppBody } from "../src/core/channels/whatsapp.ts";
import { CHANNEL_SECRETS, handleRequest } from "../scripts/api-server.ts";

const json = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request("http://local/api/appeals", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const operational = {
  name: "Иванов Иван",
  contact: "ivanov@example.ru",
  text: "Прошу отремонтировать освещение во дворе дома 12.",
  consent: true,
};

export { createIntakeStore, receiveMessage, setStatus, createOutbox, createAuditLog, signWhatsAppBody, CHANNEL_SECRETS, handleRequest, CAPTCHA_AFTER, createRateLimiter, RATE_LIMITS, json, operational };
