import { expect, test } from "bun:test";
import { BACKOFF_MINUTES, createOutbox, dueItems, enqueue, markFailed, markSent, outboxStats } from "../src/core/outbox.ts";

const now = "2026-01-02T10:00:00.000Z";
const plus = (minutes: number): string => new Date(Date.parse(now) + minutes * 60_000).toISOString();

test("очередь: элемент создаётся со статусом pending и попыткой 1", () => {
  const outbox = createOutbox();
  const item = enqueue(outbox, "ОБ-1001", "telegram", { method: "sendMessage", body: "{}" }, now);
  expect(item.status).toBe("pending");
  expect(item.attempts).toBe(0);
  expect(item.nextAttemptAt).toBe(now);
  expect(dueItems(outbox, now).length).toBe(1);
});

test("очередь: отправка закрывает элемент, ошибка откладывает по расписанию", () => {
  const outbox = createOutbox();
  const first = enqueue(outbox, "ОБ-1001", "vk", { method: "messages.send", body: "{}" }, now);
  markSent(outbox, first.id, now);
  expect(outboxStats(outbox).sent).toBe(1);
  expect(dueItems(outbox, now).length).toBe(0);

  const second = enqueue(outbox, "ОБ-1002", "telegram", { method: "sendMessage", body: "{}" }, now);
  markFailed(outbox, second.id, "timeout", now);
  expect(outboxStats(outbox).pending).toBe(1);
  expect(dueItems(outbox, now).length).toBe(0);
  expect(dueItems(outbox, plus(BACKOFF_MINUTES[0] as number)).length).toBe(1);
});

test("очередь: после предела попыток элемент уходит в ошибку и больше не повторяется", () => {
  const outbox = createOutbox();
  const item = enqueue(outbox, "ОБ-1003", "max", { method: "POST /messages", body: "{}" }, now);
  let at = now;
  for (let attempt = 0; attempt < BACKOFF_MINUTES.length; attempt += 1) {
    markFailed(outbox, item.id, "ошибка " + attempt, at);
    at = plus(60 * (attempt + 1));
  }
  markFailed(outbox, item.id, "последняя", at);
  expect(outboxStats(outbox).failed).toBe(1);
  expect(dueItems(outbox, plus(10_000)).length).toBe(0);
});

test("очередь: статистика по каналам и пустая очередь", () => {
  const outbox = createOutbox();
  enqueue(outbox, "ОБ-1001", "telegram", { method: "sendMessage", body: "{}" }, now);
  enqueue(outbox, "ОБ-1002", "telegram", { method: "sendMessage", body: "{}" }, now);
  enqueue(outbox, "ОБ-1003", "vk", { method: "messages.send", body: "{}" }, now);
  const stats = outboxStats(outbox);
  expect(stats.total).toBe(3);
  expect(stats.pending).toBe(3);
  expect(stats.byChannel.telegram).toBe(2);
  expect(stats.byChannel.vk).toBe(1);
  expect(createOutbox().items.length).toBe(0);
});

test("очередь различает ответы гражданину и служебные уведомления", () => {
  const outbox = createOutbox();
  const reply = enqueue(outbox, "ОБ-1001", "telegram", { method: "sendMessage", body: "{}" }, now);
  expect(reply.kind).toBe("reply");
  expect(reply.recipientId).toBe("");
  const escalation = enqueue(outbox, "ОБ-1001", "form", { method: "notify", body: "{}" }, now, {
    kind: "escalation",
    recipientId: "supervisor",
  });
  expect(escalation.kind).toBe("escalation");
  expect(escalation.recipientId).toBe("supervisor");
  const stats = outboxStats(outbox);
  expect(stats.byKind.reply).toBe(1);
  expect(stats.byKind.escalation).toBe(1);
  expect(stats.byKind.reminder).toBe(0);
});
