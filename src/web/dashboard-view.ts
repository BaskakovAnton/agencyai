/**
 * Панель управления: сводка по обращениям, счётчики, просроченные, выгрузка CSV.
 */
import type { Story } from "../core/story.ts";
import type { OrgRepository } from "../core/org/repository.ts";
import type { Graph } from "../types.ts";
import { buildAppealsReport, reportToCsv, type ReportAppeal } from "../core/appeals-report.ts";
import { toReportAppeals } from "../core/inbox-shape.ts";
import { INBOX_APPEALS } from "../data/inbox-demo.ts";
import { esc } from "./components.ts";
import { hrefIncident } from "./router.ts";

export const mountDashboard = (root: HTMLElement, graph: Graph, story: Story, route: import("./router.ts").Route, org?: OrgRepository): void => {
  const report = buildAppealsReport(toReportAppeals(INBOX_APPEALS), { from: "2025-12-20", to: "2026-01-31" }, "2026-01-31T12:00:00.000Z");
  const total = report.total;
  const active = report.rows.filter((r) => r.appeal.status !== "closed" && r.appeal.status !== "spam").length;
  const overdue = report.deadlines.overdue;
  const closed = report.rows.filter((r) => r.appeal.status === "closed").length;
  const overdueList = report.overdueList.slice(0, 10).map((item) =>
    '<a href="' + hrefIncident(item.appeal.publicNumber, '2026-01-31') + '">' + esc(item.appeal.publicNumber) + ' ' + esc(item.appeal.subject.slice(0, 50)) + ' просрочено</a><br>'
  ).join('');
  const csvBlob = new Blob([reportToCsv(report)], { type: "text/csv;charset=utf-8" });
  const csvUrl = URL.createObjectURL(csvBlob);
  root.innerHTML =
    '<section class="dashboard" data-dashboard>' +
    '<div class="dashboard-kpi-grid">' +
    '<div class="dashboard-kpi"><b>' + total + '</b><span>Всего</span></div>' +
    '<div class="dashboard-kpi"><b>' + active + '</b><span>В работе</span></div>' +
    '<div class="dashboard-kpi dashboard-kpi-danger"><b>' + overdue + '</b><span>Просрочено</span></div>' +
    '<div class="dashboard-kpi"><b>' + closed + '</b><span>Закрыто</span></div>' +
    '</div>' +
    (overdueList === '' ? '' : '<div class="dashboard-block"><h2>Просроченные</h2>' + overdueList + '</div>') +
    '<div class="dashboard-block"><a class="button" href="' + csvUrl + '" download="appeals-report.csv">Скачать CSV</a></div>' +
    '</section>';
};
