/** Вебхуки каналов — разбито из tests/api-server.test.ts (T-1). */
import { expect, test } from "bun:test";
import { createIntakeStore, receiveMessage, createOutbox, signWhatsAppBody, CHANNEL_SECRETS, handleRequest, json } from "./api-fixtures.ts";

test("вебхук Telegram: без секрета 403, с секретом принимается, повтор — дубль", async () => {
  const store = createIntakeStore();
  const payload = {
    update_id: 1,
    message: { message_id: 555, from: { id: 42, first_name: "Иван" }, text: "Не горит фонарь у дома 12." },
  };
  const forbidden = await handleRequest(
    new Request("http://local/ingest/telegram", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }),
    store,
  );
  expect(forbidden.status).toBe(403);

  const good = () =>
    new Request("http://local/ingest/telegram", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": CHANNEL_SECRETS.telegram },
      body: JSON.stringify(payload),
    });
  const first = await handleRequest(good(), store);
  expect(first.status).toBe(200);
  expect(((await first.json()) as { duplicate: boolean }).duplicate).toBe(false);
  const second = await handleRequest(good(), store);
  expect(((await second.json()) as { duplicate: boolean }).duplicate).toBe(true);
  expect((await handleRequest(new Request("http://local/api/appeals?channel=telegram"), store).then((r) => r.json()) as { total: number }).total).toBe(1);
});

test("вебхук VK: подтверждение отвечает кодом, без секрета сообщение отклоняется", async () => {
  const store = createIntakeStore();
  const confirmation = await handleRequest(
    new Request("http://local/ingest/vk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "confirmation", group_id: 1 }),
    }),
    store,
  );
  expect(confirmation.status).toBe(200);
  expect(await confirmation.text()).toBe(CHANNEL_SECRETS.vkConfirmation);

  const noSecret = await handleRequest(
    new Request("http://local/ingest/vk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "message_new", object: { message: { id: 7, from_id: 5, text: "Добрый день" } } }),
    }),
    store,
  );
  expect(noSecret.status).toBe(403);
});

test("вебхуки MAX и WhatsApp: без подписи/токена 403, с ними сообщение принимается", async () => {
  const store = createIntakeStore();
  const maxNo = await handleRequest(
    new Request("http://local/ingest/max", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: { id: "m1", text: "Проверка" } }) }),
    store,
  );
  expect(maxNo.status).toBe(403);
  const maxOk = await handleRequest(
    new Request("http://local/ingest/max", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + CHANNEL_SECRETS.max },
      body: JSON.stringify({ message: { id: "m1", text: "Проверка связи", author: "user-9" } }),
    }),
    store,
  );
  expect(maxOk.status).toBe(200);

  const waNo = await handleRequest(
    new Request("http://local/ingest/whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entry: [] }) }),
    store,
  );
  expect(waNo.status).toBe(403);
  const waBody = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "79990000000", text: { body: "Здравствуйте" } }] } }] }] });
  const waOk = await handleRequest(
    new Request("http://local/ingest/whatsapp", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": signWhatsAppBody(waBody, CHANNEL_SECRETS.whatsapp) },
      body: waBody,
    }),
    store,
  );
  expect(waOk.status).toBe(200);
  expect((await handleRequest(new Request("http://local/api/appeals?channel=max"), store).then((r) => r.json()) as { total: number }).total).toBe(1);
});

test("вне 24-часового окна WhatsApp ответ уходит шаблоном", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  receiveMessage(store, {
    channel: "whatsapp",
    externalMessageId: "wamid.9",
    authorExternalId: "79990000000",
    text: "Здравствуйте, вопрос по двору",
    receivedAt: "2026-01-01T10:00:00.000Z",
  });
  const number = store.appeals[0]?.publicNumber ?? "";
  const reply = await handleRequest(
    new Request("http://local/api/appeals/" + number + "/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Свободный текст" }),
    }),
    store,
    outbox,
  );
  const queued = (await reply.json()) as { mode: string };
  expect(queued.mode).toBe("template");
  expect(outbox.items[0]?.payload.method).toContain("template");
  const missing = await handleRequest(
    new Request("http://local/api/appeals/ОБ-9999/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "текст" }) }),
    store,
    outbox,
  );
  expect(missing.status).toBe(404);
});
