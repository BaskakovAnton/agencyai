import { expect, test } from "bun:test";
import type { AppealRecord } from "../src/core/intake.ts";
import { DUE_SOON_HOURS, buildAppealsReport, deadlineStateOf, inPeriod, reportToCsv } from "../src/core/appeals-report.ts";

const now = "2026-01-10T12:00:00.000Z";
const appeal = (over: Partial<AppealRecord> = {}): AppealRecord => ({
  id: "appeal-1",
  publicNumber: "ОБ-1001",
  stream: "operational",
  channel: "telegram",
  status: "new",
  citizenName: "Иван",
  contact: "ivanov@example.ru",
  subject: "Фонарь",
  createdAt: "2026-01-05T10:00:00.000Z",
  dueAt: "",
  identifiedBy: "",
  assignee: "assistant-1",
  messages: [],
  ...over,
});

const official = (hours: number, over: Partial<AppealRecord> = {}): AppealRecord =>
  appeal({
    stream: "official",
    channel: "form",
    dueAt: new Date(Date.parse(now) + hours * 3_600_000).toISOString(),
    ...over,
  });

test("период: обращение попадает в свой период и не попадает в чужой", () => {
  const january = { from: "2026-01-01", to: "2026-01-31" };
  const december = { from: "2025-12-01", to: "2025-12-31" };
  const item = appeal({ createdAt: "2026-01-05T10:00:00.000Z" });
  expect(inPeriod(item, january)).toBe(true);
  expect(inPeriod(item, december)).toBe(false);
  expect(inPeriod(appeal({ createdAt: "2026-01-31T23:30:00.000Z" }), january)).toBe(true);
  expect(inPeriod(appeal({ createdAt: "2026-02-01T00:30:00.000Z" }), january)).toBe(false);
});

test("состояние срока: просрочено, скоро срок, в запасе, закрыто, без срока", () => {
  expect(deadlineStateOf(official(-5), now).state).toBe("overdue");
  expect(deadlineStateOf(official(DUE_SOON_HOURS - 1), now).state).toBe("due_soon");
  expect(deadlineStateOf(official(DUE_SOON_HOURS + 1), now).state).toBe("on_track");
  expect(deadlineStateOf(official(-5, { status: "answered" }), now).state).toBe("closed");
  expect(deadlineStateOf(official(-5, { status: "closed" }), now).state).toBe("closed");
  expect(deadlineStateOf(appeal({ stream: "operational" }), now).state).toBe("no_deadline");
  expect(deadlineStateOf(official(-5), now).hoursLeft).toBeLessThan(0);
});

test("отчёт: сводка по каналам, потокам, статусам и срокам", () => {
  const period = { from: "2026-01-01", to: "2026-01-31" };
  const items = [
    appeal({ publicNumber: "ОБ-1", channel: "telegram", status: "new" }),
    appeal({ publicNumber: "ОБ-2", channel: "telegram", status: "in_progress", assignee: "assistant-2" }),
    appeal({ publicNumber: "ОБ-3", channel: "vk", status: "answered" }),
    official(-10, { publicNumber: "ОБ-4" }),
    official(400, { publicNumber: "ОБ-5" }),
    official(-1, { publicNumber: "ОБ-6", status: "answered" }),
    appeal({ publicNumber: "ОБ-7", createdAt: "2025-12-20T10:00:00.000Z" }),
  ];
  const report = buildAppealsReport(items, period, now);
  expect(report.total).toBe(7);
  expect(report.receivedInPeriod).toBe(6);
  expect(report.byChannel.telegram).toBe(3); // ОБ-1, ОБ-2 и декабрьский ОБ-7
  expect(report.byChannel.form).toBe(3);
  expect(report.byStream.official).toBe(3);
  expect(report.byStream.operational).toBe(4);
  expect(report.byStatus.new).toBe(4); // ОБ-1, ОБ-4, ОБ-5 и декабрьский ОБ-7
  expect(report.deadlines.overdue).toBe(1);
  expect(report.deadlines.on_track).toBe(1);
  expect(report.deadlines.closed).toBe(1);
  expect(report.deadlines.no_deadline).toBe(4);
  expect(report.overdueList.length).toBe(1);
  expect(report.overdueList[0]?.appeal.publicNumber).toBe("ОБ-4");
  expect(report.period).toEqual(period);
});

test("отчёт: просроченные идут от самых давних, пустой список — не выдумка", () => {
  const period = { from: "2026-01-01", to: "2026-01-31" };
  const items = [official(-1, { publicNumber: "ОБ-1" }), official(-50, { publicNumber: "ОБ-2" }), official(-10, { publicNumber: "ОБ-3" })];
  const report = buildAppealsReport(items, period, now);
  expect(report.overdueList.map((item) => item.appeal.publicNumber)).toEqual(["ОБ-2", "ОБ-3", "ОБ-1"]);
  const empty = buildAppealsReport([], period, now);
  expect(empty.total).toBe(0);
  expect(empty.overdueList).toEqual([]);
  expect(empty.byStatus.new).toBe(0);
});

test("выгрузка CSV: разделитель точка с запятой, экранирование и BOM для Excel", () => {
  const period = { from: "2026-01-01", to: "2026-01-31" };
  const items = [appeal({ subject: 'Яма; у дома "12"' }), official(-5, { publicNumber: "ОБ-2" })];
  const csv = reportToCsv(buildAppealsReport(items, period, now));
  expect(csv.startsWith("\uFEFF")).toBe(true);
  const lines = csv.trim().split("\r\n");
  expect(lines[0]).toContain("Номер;");
  expect(lines[0]).toContain("Состояние срока");
  expect(lines.length).toBe(3);
  expect(lines[1]).toContain('"Яма; у дома ""12"""');
  expect(lines[2]).toContain("просрочено");
});
