import { expect, test } from "bun:test";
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

test("лимит частоты: шестой запрос формы получает 429 с подсказкой", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  const post = (over: Record<string, unknown> = {}) =>
    handleRequest(json({ ...operational, captchaToken: "captcha-token-123", ...over }), store, outbox, audit, limiter);
  for (let attempt = 0; attempt < RATE_LIMITS.form.limit; attempt += 1) {
    const response = await post({ contact: "user" + attempt + "@example.ru" });
    expect(response.status).toBe(201);
  }
  const denied = await post({ contact: "user-extra@example.ru" });
  expect(denied.status).toBe(429);
  const body = (await denied.json()) as { error: string; retryAfterMs: number };
  expect(body.retryAfterMs).toBeGreaterThan(0);
  expect(body.error.toLowerCase()).toContain("слишком часто");
});

test("капча: после порога попыток форма требует токен", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  for (let attempt = 0; attempt < CAPTCHA_AFTER; attempt += 1) {
    await handleRequest(json({ ...operational, contact: "cap" + attempt + "@example.ru" }), store, outbox, audit, limiter);
  }
  const without = await handleRequest(json({ ...operational, contact: "cap-new@example.ru" }), store, outbox, audit, limiter);
  expect(without.status).toBe(400);
  expect(((await without.json()) as { error: string }).error).toContain("капча");
  const withToken = await handleRequest(
    json({ ...operational, contact: "cap-new@example.ru", captchaToken: "captcha-token-123" }),
    store,
    outbox,
    audit,
    limiter,
  );
  expect(withToken.status).toBe(201);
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

test("отчёт: сводка с просрочкой, CSV с BOM и видимость по ролям", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  // старое официальное обращение: 01.11.2025 + 30 дней = просрочено на 10.01.2026
  receiveMessage(store, {
    channel: "form",
    externalMessageId: "form-old",
    authorExternalId: "old@example.ru",
    text: "Прошу разъяснить порядок ремонта дороги на улице Садовой.",
    receivedAt: "2025-11-01T10:00:00.000Z",
    stream: "official",
    citizenName: "Мария Иванова",
    contact: "old@example.ru",
    identifiedBy: "ЕСИА:1",
  });
  setStatus(store, store.appeals[0]?.publicNumber ?? "", "in_progress", "assistant-1");
  await handleRequest(json(operational), store, outbox, audit);

  const now = "2026-01-10T12:00:00.000Z";
  const jsonResponse = await handleRequest(
    new Request("http://local/api/reports/appeals?from=2025-11-01&to=2026-01-31&now=" + now),
    store,
    outbox,
    audit,
  );
  expect(jsonResponse.status).toBe(200);
  const report = (await jsonResponse.json()) as {
    total: number;
    byChannel: Record<string, number>;
    deadlines: Record<string, number>;
    overdueList: { appeal: { publicNumber: string } }[];
  };
  expect(report.total).toBe(2);
  expect(report.byChannel.form).toBe(2);
  expect(report.deadlines.overdue).toBe(1);
  expect(report.overdueList[0]?.appeal.publicNumber).toBe("ОБ-1001");

  const csvResponse = await handleRequest(
    new Request("http://local/api/reports/appeals?from=2025-11-01&to=2026-01-31&now=" + now + "&format=csv"),
    store,
    outbox,
    audit,
  );
  expect(csvResponse.status).toBe(200);
  expect(csvResponse.headers.get("content-type") ?? "").toContain("text/csv");
  const csv = await csvResponse.text();
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("Номер;Канал");
  expect(csv).toContain("просрочено");
  expect(audit.entries.some((entry) => entry.action === "export")).toBe(true);

  const asAssistant = await handleRequest(
    new Request("http://local/api/reports/appeals?from=2025-11-01&to=2026-01-31&now=" + now, {
      headers: { "x-operator": "assistant-1" },
    }),
    store,
    outbox,
    audit,
  );
  expect(((await asAssistant.json()) as { total: number }).total).toBe(1);
});

test("напоминания: список, рассылка, повтор и журнал", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  // просроченное официальное обращение: 01.11.2025 + 30 дней = просрочено на 10.01.2026
  receiveMessage(store, {
    channel: "form",
    externalMessageId: "form-overdue",
    authorExternalId: "old@example.ru",
    text: "Прошу разъяснить порядок ремонта дороги на улице Садовой.",
    receivedAt: "2025-11-01T10:00:00.000Z",
    stream: "official",
    citizenName: "Мария Иванова",
    contact: "old@example.ru",
    identifiedBy: "ЕСИА:1",
  });
  setStatus(store, store.appeals[0]?.publicNumber ?? "", "in_progress", "assistant-1");
  const now = "2026-01-10T12:00:00.000Z";
  const list = (await (
    await handleRequest(new Request("http://local/api/reminders?now=" + now), store, outbox, audit)
  ).json()) as { total: number; items: { kind: string; recipientId: string; text: string }[] };
  expect(list.total).toBe(1);
  expect(list.items[0]?.kind).toBe("escalation");
  expect(list.items[0]?.recipientId).toBe("supervisor");
  expect(list.items[0]?.text).toContain("Просрочено");

  const mine = (await (
    await handleRequest(new Request("http://local/api/reminders?now=" + now, { headers: { "x-operator": "assistant-1" } }), store, outbox, audit)
  ).json()) as { total: number };
  expect(mine.total).toBe(1);

  const dispatch = (await (
    await handleRequest(new Request("http://local/api/reminders/dispatch?now=" + now, { method: "POST" }), store, outbox, audit)
  ).json()) as { sent: number };
  expect(dispatch.sent).toBe(1);
  expect(audit.entries.some((entry) => entry.action === "notify")).toBe(true);

  const again = (await (
    await handleRequest(new Request("http://local/api/reminders/dispatch?now=" + now, { method: "POST" }), store, outbox, audit)
  ).json()) as { sent: number };
  expect(again.sent).toBe(0);
  const afterDispatch = (await (
    await handleRequest(new Request("http://local/api/reminders?now=" + now), store, outbox, audit)
  ).json()) as { total: number; pending: number; items: { dispatched: boolean; delivery: string; attempts: number }[] };
  expect(afterDispatch.total).toBe(1);
  expect(afterDispatch.pending).toBe(0);
  expect(afterDispatch.items[0]?.dispatched).toBe(true);
  expect(afterDispatch.items[0]?.delivery).toBe("pending");
  // элемент действительно лёг в очередь, а не только в журнал
  expect(outbox.items.some((item) => item.kind === "escalation" && item.recipientId === "supervisor")).toBe(true);

  const worked = (await (await handleRequest(new Request("http://local/api/outbox/process", { method: "POST" }), store, outbox, audit)).json()) as { sent: number };
  expect(worked.sent).toBe(1);
  const delivered = (await (
    await handleRequest(new Request("http://local/api/reminders?now=" + now), store, outbox, audit)
  ).json()) as { items: { delivery: string; attempts: number }[] };
  expect(delivered.items[0]?.delivery).toBe("sent");
  expect(delivered.items[0]?.attempts).toBe(1);
});
