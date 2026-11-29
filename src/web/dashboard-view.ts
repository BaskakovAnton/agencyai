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

/** Панель управления: 4 счётчика, список просроченных, кнопка CSV. */
export const mountDashboard = (root: HTMLElement, graph: Graph, story: Story, route: import("./router.ts").Route, org?: OrgRepository): void => {
  const report = buildAppealsReport(toReportAppeals(INBOX_APPEALS), { from: "2025-12-20", to: "2026-01-31" }, "2026-01-31T12:00:00.000Z");
  const total = report.total;
  const active = report.rows.filter((r) => r.appeal.status !== "closed" && r.appeal.status !== "spam").length;
  const overdue = report.deadlines.overdue;
  const closed = report.rows.filter((r) => r.appeal.status === "closed").length;

  const overdueList = report.overdueList.slice(0, 10).map((item) =>
    '<div class="dashboard-overdue-row">' +
    '<a href="' + hrefIncident(item.appeal.publicNumber, '2026-01-31') + '">' + esc(item.appeal.publicNumber) + '</a>' +
    '<span>' + esc(item.appeal.subject.slice(0, 50)) + '</span>' +
    '<span class="dashboard-overdue-days">просрочено ' + Math.max(1, Math.round((Date.parse('2026-01-31T12:00:00.000Z') - Date.parse(item.appeal.dueAt)) / 86400000)) + ' дн.</span>' +
    '</div>'
  ).join('');

  const csvBlob = new Blob([reportToCsv(report)], { type: "text/csv;charset=utf-8" });
  const csvUrl = URL.createObjectURL(csvBlob);

  root.innerHTML =
    '<section class="dashboard" data-dashboard>' +
    '<h1 class="page-title">Панель управления</h1>' +
    '<div class="dashboard-kpi-grid">' +
    '<div class="dashboard-kpi"><b>' + total + '</b><span>Всего</span></div>' +
    '<div class="dashboard-kpi"><b>' + active + '</b><span>В работе</span></div>' +
    '<div class="dashboard-kpi dashboard-kpi-danger"><b>' + overdue + '</b><span>Просрочено</span></div>' +
    '<div class="dashboard-kpi"><b>' + closed + '</b><span>Закрыто</span></div>' +
    '</div>' +
    (overdueList === '' ? '' : '<div class="dashboard-block"><h2>Просроченные</h2><div class="dashboard-overdue-list">' + overdueList + '</div></div>') +
    '<div class="dashboard-block"><a class="button" href="' + csvUrl + '" download="appeals-report.csv">Скачать CSV</a></div>' +
    '</section>';
};
