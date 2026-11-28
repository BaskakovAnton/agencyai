import { expect, test } from "bun:test";
import { buildAppealsReport } from "../src/core/appeals-report.ts";
import { INBOX_APPEALS, toReportAppeals } from "../src/data/inbox-demo.ts";
import { buildReminders } from "../src/core/reminders.ts";
import { REPORT_PRESETS, renderReportPage } from "../src/web/report-html.ts";

const now = "2026-01-02T12:00:00.000Z";
const period = { from: "2026-01-01", to: "2026-01-31" };
const report = buildAppealsReport(toReportAppeals(INBOX_APPEALS), period, now);

test("набор для отчёта: сроки и поля переносятся без выдумок", () => {
  const rows = toReportAppeals(INBOX_APPEALS);
  expect(rows.length).toBe(INBOX_APPEALS.length);
  expect(rows[0]?.createdAt).toBe(INBOX_APPEALS[0]?.receivedAt);
  expect(rows[0]?.citizenName).toBe(INBOX_APPEALS[0]?.citizen);
  expect(rows.filter((row) => row.dueAt !== "").length).toBe(report.byStream.official);
});

test("экран отчёта: сводка, каналы, сроки и выгрузка", () => {
  const html = renderReportPage(report, period, "2026-01");
  expect(html).toContain("data-report");
  expect(html).toContain("data-report-csv");
  expect(html).toContain("Просрочено");
  expect(html).toContain("ВКонтакте");
  expect(html).toContain("официальных");
  expect(html).toContain("срока");
  for (const preset of REPORT_PRESETS) expect(html).toContain('data-report-period="' + preset.id + '"');
  expect(html).toContain('aria-pressed="true"');
});

test("просроченные перечислены с номером и сроком, пустой список объясняется", () => {
  const overdue = renderReportPage(report, period, "2026-01");
  if (report.overdueList.length > 0) {
    expect(overdue).toContain(report.overdueList[0]!.appeal.publicNumber);
    expect(overdue).toContain("data-report-overdue");
  }
  const empty = buildAppealsReport([], period, now);
  const html = renderReportPage(empty, period, "all");
  expect(html).toContain("Нет данных за период");
  expect(html).toContain("Просрочено");
});

test("напоминания и эскалация: получатель назван, пустой список объясняется", () => {
  const reminders = buildReminders(report.rows.map((row) => row.appeal), now);
  const html = renderReportPage(report, period, "2026-01", reminders);
  expect(html).toContain("data-report-reminders-block");
  expect(html).toContain("Просрочено");
  expect(html).toContain("Руководитель");
  expect(html).toContain("эскалация");
  const quiet = renderReportPage(report, period, "2026-01", []);
  expect(quiet).toContain("Напоминаний нет");
});

test("в демонстрационном наборе есть просроченное официальное обращение", () => {
  const overdue = report.rows.filter((row) => row.state === "overdue");
  expect(overdue.length).toBeGreaterThan(0);
  expect(overdue[0]?.appeal.stream).toBe("official");
});
