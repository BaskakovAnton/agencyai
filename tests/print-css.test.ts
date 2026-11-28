import { expect, test } from "bun:test";
import { renderInboxList } from "../src/web/inbox-html.ts";
import { reportToCsv } from "../src/core/appeals-report.ts";
import { buildAppealsReport } from "../src/core/appeals-report.ts";
import { INBOX_APPEALS, toReportAppeals } from "../src/data/inbox-demo.ts";
import { renderPrintHeader, renderReportPage } from "../src/web/report-html.ts";

const printCss = await Bun.file("src/web/print.css").text();

test("правила печати: управляющие элементы скрыты, строки не рвутся", () => {
  expect(printCss).toContain(".inbox-filters");
  expect(printCss).toContain(".inbox-operators");
  expect(printCss).toContain(".inbox-audit");
  expect(printCss).toContain(".report-periods");
  expect(printCss).toContain("break-inside: avoid");
  expect(printCss).toContain(".print-only");
});

test("печатная шапка: бренд, раздел и честная пометка о демонстрации", () => {
  const header = renderPrintHeader("Входящие", "оператор: Руководитель · 15 обращений");
  expect(header).toContain("print-only");
  expect(header).toContain("ДЕПУТАТ 360");
  expect(header).toContain("Входящие");
  expect(header).toContain("Руководитель");
  expect(header.toLowerCase()).toContain("демонстрационн");
});

test("печатная шапка попадает и в список входящих, и в отчёт", () => {
  const inbox = renderInboxList(INBOX_APPEALS);
  expect(inbox).toContain("print-only");
  const report = buildAppealsReport(toReportAppeals(), { from: "2026-01-01", to: "2026-01-31" }, "2026-01-02T12:00:00.000Z");
  const html = renderReportPage(report, { from: "2026-01-01", to: "2026-01-31" }, "2026-01");
  expect(html).toContain("print-only");
  expect(reportToCsv(report).length).toBeGreaterThan(100);
});
