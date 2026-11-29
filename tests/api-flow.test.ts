/** Список, карточка, статус и ответы — разбито из tests/api-server.test.ts (T-1). */
import { expect, test } from "bun:test";
import { createIntakeStore, createOutbox, handleRequest, json, operational } from "./api-fixtures.ts";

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
      body: JSON.stringify({ status: "in_progress", assignee: "assistant-1" }),
    }),
    store,
  );
  expect(moved.status).toBe(200);
  const updated = (await moved.json()) as { status: string; assignee: string };
  expect(updated.status).toBe("in_progress");
  expect(updated.assignee).toBe("assistant-1");
  expect((await handleRequest(new Request("http://local/api/appeals/ОБ-9999"), store)).status).toBe(404);
  expect((await handleRequest(new Request("http://local/nope"), store)).status).toBe(404);
});

test("ответ в канал ставится в очередь и уходит воркеру", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const created = await handleRequest(json({ ...operational, text: "Прошу помочь с освещением во дворе." }), store, outbox);
  const number = ((await created.json()) as { publicNumber: string }).publicNumber;
  const reply = await handleRequest(
    new Request("http://local/api/appeals/" + number + "/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Принято в работу, ответим в течение дня." }),
    }),
    store,
    outbox,
  );
  expect(reply.status).toBe(200);
  const queued = (await reply.json()) as { queued: boolean; mode: string; itemId: string };
  expect(queued.queued).toBe(true);
  expect(queued.mode).toBe("free");
  const stats = (await (await handleRequest(new Request("http://local/api/outbox"), store, outbox)).json()) as {
    pending: number;
    byChannel: Record<string, number>;
  };
  expect(stats.pending).toBe(1);
  expect(stats.byChannel.form).toBe(1);
  const processed = await handleRequest(new Request("http://local/api/outbox/process", { method: "POST" }), store, outbox);
  expect(((await processed.json()) as { sent: number }).sent).toBe(1);
});
