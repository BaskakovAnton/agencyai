import { expect, test } from "bun:test";
import { createIntakeStore } from "../src/core/intake.ts";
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

test("форма: оперативное сообщение принимается, неверные данные отклоняются с причинами", async () => {
  const store = createIntakeStore();
  const ok = await handleRequest(json(operational), store);
  expect(ok.status).toBe(201);
  const created = (await ok.json()) as { publicNumber: string; stream: string; dueAt: string };
  expect(created.publicNumber).toMatch(/^ОБ-/);
  expect(created.stream).toBe("operational");
  expect(created.dueAt).toBe("");

  const bad = await handleRequest(json({ ...operational, text: "мало" }), store);
  expect(bad.status).toBe(400);
  const problems = (await bad.json()) as { issues: { field: string }[] };
  expect(problems.issues.map((issue) => issue.field)).toContain("text");
});

test("форма: официальное обращение требует идентификации", async () => {
  const store = createIntakeStore();
  const without = await handleRequest(json({ ...operational, stream: "official" }), store);
  expect(without.status).toBe(400);
  const withId = await handleRequest(
    json({ ...operational, stream: "official", identifiedBy: "ЕСИА:777" }),
    store,
  );
  expect(withId.status).toBe(201);
  const created = (await withId.json()) as { stream: string; dueAt: string };
  expect(created.stream).toBe("official");
  expect(created.dueAt).not.toBe("");
});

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
  const waOk = await handleRequest(
    new Request("http://local/ingest/whatsapp", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=deadbeef" },
      body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "79990000000", text: { body: "Здравствуйте" } }] } }] }] }),
    }),
    store,
  );
  expect(waOk.status).toBe(200);
  expect((await handleRequest(new Request("http://local/api/appeals?channel=max"), store).then((r) => r.json()) as { total: number }).total).toBe(1);
});

test("список, карточка и смена статуса через API", async () => {
  const store = createIntakeStore();
  await handleRequest(json(operational), store);
  const list = (await (await handleRequest(new Request("http://local/api/appeals"), store)).json()) as {
    total: number;
    items: { publicNumber: string; status: string }[];
  };
  expect(list.total).toBe(1);
  const number = list.items[0]?.publicNumber ?? "";
  const single = await handleRequest(new Request("http://local/api/appeals/" + number), store);
  expect(single.status).toBe(200);
  const moved = await handleRequest(
    new Request("http://local/api/appeals/" + number + "/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "in_progress", assignee: "помощник-1" }),
    }),
    store,
  );
  expect(moved.status).toBe(200);
  const updated = (await moved.json()) as { status: string; assignee: string };
  expect(updated.status).toBe("in_progress");
  expect(updated.assignee).toBe("помощник-1");
  expect((await handleRequest(new Request("http://local/api/appeals/ОБ-9999"), store)).status).toBe(404);
  expect((await handleRequest(new Request("http://local/nope"), store)).status).toBe(404);
});
