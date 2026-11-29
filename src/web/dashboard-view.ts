/**
 * Панель управления: сводка по обращениям.
 */
import type { Story } from "../core/story.ts";
import type { OrgRepository } from "../core/org/repository.ts";
import type { Graph } from "../types.ts";
import { INBOX_APPEALS } from "../data/inbox-demo.ts";
import type { InboxDataAppeal } from "../core/inbox-shape.ts";
import { buildAppealsReport, reportToCsv } from "../core/appeals-report.ts";
import { toReportAppeals } from "../core/inbox-shape.ts";
import { esc } from "./components.ts";
import { hrefIncident } from "./router.ts";

interface DashData {
  total: number;
  active: number;
  overdue: number;
  closed: number;
  byStatus: Record<string, number>;
  byChannel: Record<string, number>;
  overdueList: { number: string; subject: string; days: number }[];
}

const CHANNEL_ICONS: Record<string, string> = { telegram: "✈", vk: "◉", whatsapp: "✆", form: "◻", max: "◆", ok: "◎" };
const STATUS_LABELS: Record<string, string> = { new: "Новых", in_progress: "В работе", answered: "Отвечено", closed: "Закрыто", spam: "Спам" };
const STATUS_COLORS: Record<string, string> = { new: "#2563eb", in_progress: "#ca8a04", answered: "#16a34a", closed: "#6b7280", spam: "#dc2626" };
const DAY_MS = 86400000;

const buildDash = (appeals: readonly InboxDataAppeal[]): DashData => {
  const now = "2026-01-31T12:00:00.000Z";
  const total = appeals.length;
  const statusCounts: Record<string, number> = {};
  const channelCounts: Record<string, number> = {};
  let active = 0, overdue = 0, closed = 0;
  const overdueList: { number: string; subject: string; days: number }[] = [];

  for (const a of appeals) {
    statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1;
    channelCounts[a.channel] = (channelCounts[a.channel] ?? 0) + 1;
    if (a.status === "closed") closed++;
    else active++;
    if (a.stream === "official" && a.dueAt !== "" && a.dueAt < now && a.status !== "closed" && a.status !== "spam") {
      overdue++;
      const days = Math.max(1, Math.round((Date.parse(now) - Date.parse(a.dueAt)) / DAY_MS));
      if (overdueList.length < 10) overdueList.push({ number: a.publicNumber, subject: a.subject, days });
    }
  }
  return { total, active, overdue, closed, byStatus: statusCounts, byChannel: channelCounts, overdueList };
};

export const mountDashboard = (root: HTMLElement, graph: Graph, story: Story, route: import("./router.ts").Route, org?: OrgRepository): void => {
  const data = buildDash(INBOX_APPEALS);

  const statusRow = Object.entries(STATUS_LABELS)
    .map(([key, label]) => {
      const count = data.byStatus[key] ?? 0;
      const pct = data.total > 0 ? Math.round(count / data.total * 100) : 0;
      return count > 0 ? '<span style="background:' + STATUS_COLORS[key] + ';width:' + pct + '%" title="' + label + ': ' + count + '">' + count + '</span>' : '';
    }).filter(Boolean).join('');

  const channelRow = Object.entries(CHANNEL_ICONS)
    .map(([key, icon]) => {
      const count = data.byChannel[key] ?? 0;
      return count > 0 ? '<span class="dash-channel-chip">' + icon + ' ' + count + '</span>' : '';
    }).filter(Boolean).join('');

  const overdueHtml = data.overdueList.length === 0
    ? '<p class="muted">Просроченных нет</p>'
    : data.overdueList.map(item =>
      '<a class="dash-overdue-item" href="' + hrefIncident(item.number, '2026-01-31') + '">' +
      '<b>' + esc(item.number) + '</b> ' + esc(item.subject.slice(0, 50)) + ' <span class="feed-badge feed-overdue">' + item.days + ' дн.</span></a>'
    ).join('');

  const csvReport = buildAppealsReport(toReportAppeals(INBOX_APPEALS), { from: "2025-12-20", to: "2026-01-31" }, "2026-01-31T12:00:00.000Z");
  const csvUrl = URL.createObjectURL(new Blob([reportToCsv(csvReport)], { type: "text/csv;charset=utf-8" }));

  root.innerHTML =
    '<section class="dashboard" data-dashboard>' +
    '<div class="dash-header">' +
    '<h2 class="dash-period">Срез на 31 января 2026</h2>' +
    '<span class="dash-total">' + data.total + ' обращений</span>' +
    '</div>' +
    '<div class="dash-kpis">' +
    '<div class="dash-kpi">' + data.total + '<span>Всего</span></div>' +
    '<div class="dash-kpi">' + data.active + '<span>В работе</span></div>' +
    '<div class="dash-kpi dash-kpi--bad">' + data.overdue + '<span>Просрочено</span></div>' +
    '<div class="dash-kpi dash-kpi--done">' + data.closed + '<span>Закрыто</span></div>' +
    '</div>' +
    '<div class="dash-grid">' +
    '<div class="dash-card"><h3>По статусам</h3><div class="dash-bar">' + statusRow + '</div></div>' +
    '<div class="dash-card"><h3>По каналам</h3><div class="dash-channels">' + channelRow + '</div></div>' +
    '</div>' +
    '<div class="dash-overdue"><h3>Просроченные</h3>' + overdueHtml + '</div>' +
    '<div class="dash-actions">' +
    '<a class="button" href="#feed">Лента</a>' +
    '<a class="button" href="#inbox">Обращения</a>' +
    '<a class="button" href="' + csvUrl + '" download="appeals-report.csv">Скачать CSV</a>' +
    '</div>' +
    '</section>';
};
