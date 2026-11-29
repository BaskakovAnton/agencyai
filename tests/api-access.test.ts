/** Доступ, журнал и вложения — разбито из tests/api-server.test.ts (T-1). */
import { expect, test } from "bun:test";
import { createIntakeStore, createOutbox, createAuditLog, handleRequest, json, operational } from "./api-fixtures.ts";

test("доступ: помощник видит только свои обращения, не читает журнал и не меняет чужое", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const assign = async (number: string, assignee: string): Promise<number> => {
    const response = await handleRequest(
      new Request("http://local/api/appeals/" + number + "/status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "in_progress", assignee }),
      }),
      store,
      outbox,
      audit,
    );
    return response.status;
  };
  const first = (await (await handleRequest(json(operational), store, outbox, audit)).json()) as { publicNumber: string };
  expect(await assign(first.publicNumber, "assistant-1")).toBe(200);
  // Другой гражданин: иначе ядро объединит сообщения в одно обращение.
  const second = (await (await handleRequest(json({ ...operational, name: "Петров Пётр", contact: "petrov@example.ru" }), store, outbox, audit)).json()) as { publicNumber: string };
  expect(await assign(second.publicNumber, "assistant-2")).toBe(200);

  const asAssistant = await handleRequest(
    new Request("http://local/api/appeals", { headers: { "x-operator": "assistant-1" } }),
    store,
    outbox,
    audit,
  );
  const list = (await asAssistant.json()) as { total: number; items: { publicNumber: string }[] };
  expect(list.total).toBe(1);
  expect(list.items[0]?.publicNumber).toBe(first.publicNumber);

  const forbidden = await handleRequest(
    new Request("http://local/api/audit", { headers: { "x-operator": "assistant-1" } }),
    store,
    outbox,
    audit,
  );
  expect(forbidden.status).toBe(403);

  const allowed = await handleRequest(
    new Request("http://local/api/audit", { headers: { "x-operator": "supervisor" } }),
    store,
    outbox,
    audit,
  );
  expect(allowed.status).toBe(200);
  const entries = (await allowed.json()) as { entries: { action: string; actorId: string }[] };
  expect(entries.entries.length).toBeGreaterThanOrEqual(2);
  expect(entries.entries.some((entry) => entry.action === "status")).toBe(true);

  const foreign = await handleRequest(
    new Request("http://local/api/appeals/" + second.publicNumber + "/status", {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator": "assistant-1" },
      body: JSON.stringify({ status: "closed" }),
    }),
    store,
    outbox,
    audit,
  );
  expect(foreign.status).toBe(403);

  const own = await handleRequest(
    new Request("http://local/api/appeals/" + first.publicNumber + "/reply", {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator": "assistant-1" },
      body: JSON.stringify({ text: "Ответ по существу" }),
    }),
    store,
    outbox,
    audit,
  );
  expect(own.status).toBe(200);
  expect(audit.entries.some((entry) => entry.action === "reply" && entry.actorId === "assistant-1")).toBe(true);
});

test("вложения: правила проверяются, файл не выдаётся до вердикта", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const created = (await (await handleRequest(json(operational), store, outbox, audit)).json()) as { publicNumber: string };
  const upload = (body: Record<string, unknown>) =>
    handleRequest(
      new Request("http://local/api/appeals/" + created.publicNumber + "/attachments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      store,
      outbox,
      audit,
    );
  const bad = await upload({ name: "скрипт.exe", mime: "application/x-msdownload", size: 1024 });
  expect(bad.status).toBe(400);
  expect(((await bad.json()) as { error: string }).error.toLowerCase()).toContain("недопустимый тип");

  const good = await upload({ name: "акт.pdf", mime: "application/pdf", size: 2048 });
  expect(good.status).toBe(201);
  const record = (await good.json()) as { id: string; status: string };
  expect(record.status).toBe("pending");

  const beforeScan = await handleRequest(new Request("http://local/api/attachments/" + record.id), store, outbox, audit);
  expect(beforeScan.status).toBe(409);
  expect(((await beforeScan.json()) as { error: string }).error).toContain("проверка");

  const scan = await handleRequest(
    new Request("http://local/api/attachments/" + record.id + "/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "clean" }),
    }),
    store,
    outbox,
    audit,
  );
  expect(scan.status).toBe(200);
  const afterScan = await handleRequest(new Request("http://local/api/attachments/" + record.id), store, outbox, audit);
  expect(afterScan.status).toBe(200);

  const infected = (await (await upload({ name: "счёт.pdf", mime: "application/pdf", size: 1024 })).json()) as { id: string };
  await handleRequest(
    new Request("http://local/api/attachments/" + infected.id + "/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "infected" }),
    }),
    store,
    outbox,
    audit,
  );
  const blocked = await handleRequest(new Request("http://local/api/attachments/" + infected.id), store, outbox, audit);
  expect(blocked.status).toBe(409);
  expect(((await blocked.json()) as { error: string }).error).toContain("зараж");
});
