import { expect, test } from "bun:test";
import type { ReportAppeal } from "../src/core/appeals-report.ts";
import { SUPERVISOR_ID, buildReminders, reminderKey } from "../src/core/reminders.ts";

const now = "2026-01-10T12:00:00.000Z";
const appeal = (over: Partial<ReportAppeal> = {}): ReportAppeal => ({
  publicNumber: "ОБ-1001",
  channel: "form",
  stream: "official",
  status: "in_progress",
  createdAt: "2025-12-01T12:00:00.000Z",
  dueAt: "2026-01-10T12:00:00.000Z",
  citizenName: "Иванов Иван",
  subject: "Прошу отремонтировать освещение",
  assignee: "assistant-1",
  ...over,
});

const hours = (h: number): string => new Date(Date.parse(now) + h * 3_600_000).toISOString();

test("просроченное официальное обращение даёт эскалацию руководителю", () => {
  const list = buildReminders([appeal({ dueAt: hours(-50) })], now);
  expect(list.length).toBe(1);
  const item = list[0]!;
  expect(item.kind).toBe("escalation");
  expect(item.recipientId).toBe(SUPERVISOR_ID);
  expect(item.hoursLeft).toBeLessThan(0);
  expect(item.text).toContain("Просрочено");
  expect(item.text).toContain("ОБ-1001");
});

test("скоро срок: напоминание исполнителю, а без исполнителя — руководителю", () => {
  const mine = buildReminders([appeal({ dueAt: hours(20) })], now);
  expect(mine[0]?.kind).toBe("reminder");
  expect(mine[0]?.recipientId).toBe("assistant-1");
  expect(mine[0]?.text).toContain("20 ч");
  const free = buildReminders([appeal({ dueAt: hours(30), assignee: "" })], now);
  expect(free[0]?.recipientId).toBe(SUPERVISOR_ID);
  expect(free[0]?.text).toContain("нет исполнителя");
});

test("в запасе, закрытые и оперативные обращения напоминаний не дают", () => {
  expect(buildReminders([appeal({ dueAt: hours(200) })], now)).toEqual([]);
  expect(buildReminders([appeal({ dueAt: hours(-50), status: "answered" })], now)).toEqual([]);
  expect(buildReminders([appeal({ dueAt: hours(-50), status: "closed" })], now)).toEqual([]);
  expect(buildReminders([appeal({ stream: "operational", dueAt: "" })], now)).toEqual([]);
});

test("повтор не отправляется дважды в один день, но появляется на следующий", () => {
  const item = appeal({ dueAt: hours(-5) });
  const first = buildReminders([item], now);
  expect(first.length).toBe(1);
  const sent = new Set([first[0]!.dedupeKey]);
  expect(buildReminders([item], now, sent)).toEqual([]);
  const tomorrow = "2026-01-11T12:00:00.000Z";
  const next = buildReminders([item], tomorrow, sent);
  expect(next.length).toBe(1);
  expect(next[0]?.dedupeKey).not.toBe(first[0]?.dedupeKey);
  expect(reminderKey("reminder", "ОБ-1001", now)).toContain("2026-01-10");
});

test("эскалации идут первыми и от самых давних", () => {
  const items = [
    appeal({ publicNumber: "ОБ-2", dueAt: hours(30) }),
    appeal({ publicNumber: "ОБ-3", dueAt: hours(-10) }),
    appeal({ publicNumber: "ОБ-4", dueAt: hours(-70) }),
  ];
  const list = buildReminders(items, now);
  expect(list.map((item) => item.appealNumber)).toEqual(["ОБ-4", "ОБ-3", "ОБ-2"]);
  expect(list.map((item) => item.kind)).toEqual(["escalation", "escalation", "reminder"]);
});
