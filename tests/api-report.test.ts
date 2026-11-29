/** Отчёт и напоминания — разбито из tests/api-server.test.ts (T-1). */
import { expect, test } from "bun:test";
import { createIntakeStore, receiveMessage, setStatus, createOutbox, createAuditLog, handleRequest, json, operational } from "./api-fixtures.ts";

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
