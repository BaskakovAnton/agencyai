import { expect, test } from "bun:test";
import type { ReportAppeal } from "../src/core/appeals-report.ts";
import { BACKOFF_MINUTES, createOutbox, enqueue, markFailed, markSent } from "../src/core/outbox.ts";
import { buildReminders } from "../src/core/reminders.ts";
import { DELIVERY_TITLES, joinDelivery } from "../src/core/reminder-delivery.ts";

const now = "2026-01-10T12:00:00.000Z";
const hours = (h: number): string => new Date(Date.parse(now) + h * 3_600_000).toISOString();

const appeal: ReportAppeal = {
  publicNumber: "ОБ-1001",
  channel: "form",
  stream: "official",
  status: "in_progress",
  createdAt: "2025-12-01T12:00:00.000Z",
  dueAt: hours(-50),
  citizenName: "Иванов Иван",
  subject: "Прошу отремонтировать освещение",
  assignee: "assistant-1",
};

test("напоминание без элемента очереди считается неотправленным", () => {
  const reminders = buildReminders([appeal], now);
  const delivery = joinDelivery(reminders, createOutbox());
  expect(delivery.length).toBe(1);
  expect(delivery[0]?.status).toBe("unsent");
  expect(delivery[0]?.attempts).toBe(0);
});

test("поставленное в очередь напоминание показывает состояние очереди", () => {
  const reminders = buildReminders([appeal], now);
  const outbox = createOutbox();
  const item = enqueue(outbox, "ОБ-1001", "form", { method: "notify", body: "{}" }, now, {
    kind: "escalation",
    recipientId: "supervisor",
  });
  expect(joinDelivery(reminders, outbox)[0]?.status).toBe("pending");
  markSent(outbox, item.id, now);
  expect(joinDelivery(reminders, outbox)[0]?.status).toBe("sent");
  const other = createOutbox();
  const failed = enqueue(other, "ОБ-1001", "form", { method: "notify", body: "{}" }, now, {
    kind: "escalation",
    recipientId: "supervisor",
  });
  markFailed(other, failed.id, "таймаут", now);
  // одна осечка — ещё не ошибка: элемент ждёт повтора по расписанию
  const retry = joinDelivery(reminders, other)[0];
  expect(retry?.status).toBe("pending");
  expect(retry?.attempts).toBe(1);
  expect(retry?.lastError).toBe("таймаут");
  // повторы исчерпаны — элемент признан неудачным
  for (let attempt = 0; attempt < BACKOFF_MINUTES.length; attempt += 1) {
    markFailed(other, failed.id, "ошибка " + attempt, now);
  }
  const dead = joinDelivery(reminders, other)[0];
  expect(dead?.status).toBe("failed");
  expect(dead?.attempts).toBeGreaterThan(BACKOFF_MINUTES.length);
  expect(dead?.lastError).toContain("ошибка");
});

test("чужой элемент очереди не путается с напоминанием", () => {
  const reminders = buildReminders([appeal], now);
  const outbox = createOutbox();
  enqueue(outbox, "ОБ-1001", "form", { method: "notify", body: "{}" }, now, { kind: "escalation", recipientId: "assistant-2" });
  enqueue(outbox, "ОБ-1001", "form", { method: "notify", body: "{}" }, now, { kind: "reminder", recipientId: "supervisor" });
  expect(joinDelivery(reminders, outbox)[0]?.status).toBe("unsent");
});

test("подписи состояний доставки на русском", () => {
  expect(DELIVERY_TITLES.pending).toBe("в очереди");
  expect(DELIVERY_TITLES.sent).toBe("отправлено");
  expect(DELIVERY_TITLES.failed).toContain("ошибка");
  expect(DELIVERY_TITLES.unsent).toContain("не отправлено");
});
