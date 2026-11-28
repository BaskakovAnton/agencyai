import { expect, test } from "bun:test";
import { buildTelegramReply, parseTelegramUpdate, verifyTelegramSecret } from "../src/core/channels/telegram.ts";
import { buildVkReply, parseVkEvent, verifyVkSecret } from "../src/core/channels/vk.ts";
import { parseWhatsAppPayload, replyMode, signWhatsAppBody, verifyWhatsAppSignature } from "../src/core/channels/whatsapp.ts";

const receivedAt = "2026-01-02T10:15:00.000Z";

test("telegram: секрет сравнивается точно, чужой не проходит", () => {
  expect(verifyTelegramSecret("tg-secret", "tg-secret")).toBe(true);
  expect(verifyTelegramSecret("tg-secret ", "tg-secret")).toBe(false);
  expect(verifyTelegramSecret(null, "tg-secret")).toBe(false);
  expect(verifyTelegramSecret("tg-secret", "")).toBe(false);
});

test("telegram: разбор сообщения и отказ на мусоре", () => {
  const ok = parseTelegramUpdate({ update_id: 1, message: { message_id: 55, from: { id: 42, first_name: "Иван" }, text: "Не горит фонарь" } }, receivedAt);
  expect(ok.ok).toBe(true);
  if (ok.ok) {
    expect(ok.message.channel).toBe("telegram");
    expect(ok.message.externalMessageId).toBe("55");
    expect(ok.message.authorExternalId).toBe("42");
    expect(ok.message.citizenName).toBe("Иван");
    expect(ok.message.receivedAt).toBe(receivedAt);
  }
  for (const bad of [null, {}, { message: {} }, { message: { message_id: 1, from: {}, text: "   " } }]) {
    const result = parseTelegramUpdate(bad, receivedAt);
    expect(result.ok).toBe(false);
  }
  expect(buildTelegramReply("Ответ гражданину").method).toBe("sendMessage");
});

test("vk: подтверждение, секрет и разбор события", () => {
  expect(parseVkEvent({ type: "confirmation", group_id: 1 }, receivedAt)).toEqual({ kind: "confirmation" });
  expect(verifyVkSecret("vk-secret", "vk-secret")).toBe(true);
  expect(verifyVkSecret("чужой", "vk-secret")).toBe(false);
  const ok = parseVkEvent({ type: "message_new", secret: "vk-secret", object: { message: { id: 7, from_id: 5, text: "Добрый день" } } }, receivedAt);
  expect(ok.kind).toBe("message");
  if (ok.kind === "message") {
    expect(ok.message.channel).toBe("vk");
    expect(ok.message.externalMessageId).toBe("7");
    expect(ok.message.authorExternalId).toBe("5");
  }
  expect(parseVkEvent({ type: "message_new", object: {} }, receivedAt).kind).toBe("invalid");
  expect(buildVkReply("5", "Ответ").method).toBe("messages.send");
});

test("whatsapp: подпись тела проверяется HMAC-SHA256, чужая не проходит", async () => {
  const body = JSON.stringify({ entry: [] });
  const signature = signWhatsAppBody(body, "app-secret");
  expect(signature.startsWith("sha256=")).toBe(true);
  expect(await verifyWhatsAppSignature(body, signature, "app-secret")).toBe(true);
  expect(await verifyWhatsAppSignature(body, signature, "другой-секрет")).toBe(false);
  expect(await verifyWhatsAppSignature(body, null, "app-secret")).toBe(false);
  expect(await verifyWhatsAppSignature(body, "sha256=deadbeef", "app-secret")).toBe(false);
});

test("whatsapp: разбор полезной нагрузки и правило 24-часового окна", () => {
  const payload = {
    entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "79990000000", timestamp: "1767348000", text: { body: "Здравствуйте" } }] } }] }],
  };
  const parsed = parseWhatsAppPayload(payload, receivedAt);
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.message.channel).toBe("whatsapp");
    expect(parsed.message.externalMessageId).toBe("wamid.1");
    expect(parsed.message.authorExternalId).toBe("79990000000");
  }
  expect(parseWhatsAppPayload({ entry: [] }, receivedAt).ok).toBe(false);

  const inbound = "2026-01-02T10:00:00.000Z";
  expect(replyMode(inbound, "2026-01-02T20:00:00.000Z")).toBe("free");
  expect(replyMode(inbound, "2026-01-03T09:59:00.000Z")).toBe("free");
  expect(replyMode(inbound, "2026-01-03T10:01:00.000Z")).toBe("template");
  expect(replyMode("", "2026-01-03T10:01:00.000Z")).toBe("template");
});
