import { STATE_TITLES, type AppealsReport, type DeadlineState, type ReportPeriod } from "../core/appeals-report.ts";
import { CHANNEL_TITLES, STATUS_TITLES, type ChannelId } from "../core/intake.ts";
import { buildReminders, type Reminder } from "../core/reminders.ts";
import { operatorById } from "../core/access.ts";
import { esc, renderEmptyState } from "./components.ts";

/** Периоды отчёта. «Сейчас» зафиксировано днём демонстрации, чтобы числа были воспроизводимы. */
export interface ReportPreset {
  readonly id: string;
  readonly title: string;
  readonly period: ReportPeriod;
  readonly now: string;
}

export const DEMO_NOW = "2026-01-02T12:00:00.000Z";

export const REPORT_PRESETS: readonly ReportPreset[] = [
  { id: "2026-01", title: "Январь 2026", period: { from: "2026-01-01", to: "2026-01-31" }, now: DEMO_NOW },
  { id: "2025-12", title: "Декабрь 2025", period: { from: "2025-12-01", to: "2025-12-31" }, now: DEMO_NOW },
  { id: "all", title: "Всё время", period: { from: "2025-01-01", to: "2026-12-31" }, now: DEMO_NOW },
];

const CHANNELS = Object.keys(CHANNEL_TITLES) as ChannelId[];

const day = (iso: string): string => (iso === "" ? "—" : iso.slice(0, 10).split("-").reverse().join("."));

const card = (label: string, value: number | string): string =>
  '<div class="report-card"><span class="report-card-value">' + value + '</span><span class="report-card-label">' + label + "</span></div>";

export const renderReportSummary = (report: AppealsReport): string =>
  '<div class="report-cards" data-report-cards>' +
  card("всего обращений", report.total) +
  card("за период", report.receivedInPeriod) +
  card("официальных", report.byStream.official) +
  card("оперативных", report.byStream.operational) +
  card("Просрочено", report.deadlines.overdue) +
  card("скоро срок", report.deadlines.due_soon) +
  card("закрыто", report.deadlines.closed) +
  "</div>";

const channelRows = (report: AppealsReport): string =>
  CHANNELS.filter((channel) => report.byChannel[channel] > 0)
    .map(
      (channel) =>
        "<tr><td>" + CHANNEL_TITLES[channel] + "</td><td>" + report.byChannel[channel] + "</td><td>" +
        report.rows.filter((row) => row.appeal.channel === channel && row.state === "overdue").length + "</td></tr>",
    )
    .join("");

export const renderReportChannels = (report: AppealsReport): string => {
  if (report.total === 0) return renderEmptyState("Нет данных за период", " data-report-empty");
  return (
    '<h2 class="report-title">По каналам</h2><table class="report-table" data-report-channels><thead><tr><th>Канал</th><th>Всего</th><th>Просрочено</th></tr></thead><tbody>' +
    channelRows(report) +
    "</tbody></table>"
  );
};

export const renderReportOverdue = (report: AppealsReport): string => {
  const items = report.overdueList
    .slice(0, 6)
    .map(
      (row: DeadlineState) =>
        "<li>" + esc(row.appeal.publicNumber) + " · " + CHANNEL_TITLES[row.appeal.channel] + " · срок " +
        day(row.appeal.dueAt) + " · <b>" + STATE_TITLES[row.state] + "</b> на " + Math.abs(Math.round(row.hoursLeft / 24)) + " дн.</li>",
    )
    .join("");
  return (
    '<div class="report-overdue-wrap" data-report-overdue><h2 class="report-title">Контроль сроков</h2>' +
    '<p class="muted">Официальные обращения — 30 дней с момента регистрации. Состояния: ' +
    STATE_TITLES.on_track + " · " + STATE_TITLES.due_soon + " · " + STATE_TITLES.overdue + " · " + STATE_TITLES.closed + " · " + STATE_TITLES.no_deadline + ".</p>" +
    (items === "" ? '<p class="muted">Просроченных нет.</p>' : '<ol class="report-overdue">' + items + "</ol>") +
    '<p class="muted">Статусы: ' +
    (Object.keys(STATUS_TITLES) as (keyof typeof STATUS_TITLES)[])
      .filter((status) => report.byStatus[status] > 0)
      .map((status) => STATUS_TITLES[status] + " — " + report.byStatus[status])
      .join(" · ") +
    "</p></div>"
  );
};

/** Печатная шапка: бренд, раздел и честная пометка о демонстрации. */
export const renderPrintHeader = (section: string, details: string): string =>
  '<div class="print-only print-header" data-print-header><b>ДЕПУТАТ 360° · ПРИЁМНАЯ ДЕПУТАТА</b><span>' + esc(section) + " · " + esc(details) +
  '</span><span>Демонстрационная версия: данные вымышленные, документ не является официальным.</span></div>';

/** Напоминания и эскалации: кто получит и почему. */
export const renderReportReminders = (reminders: readonly Reminder[]): string => {
  const items = reminders
    .map(
      (reminder) =>
        '<li class="report-reminder" data-report-reminder="' + esc(reminder.appealNumber) + '">' +
        '<span class="report-reminder-kind">' + (reminder.kind === "escalation" ? "эскалация" : "напоминание") + "</span> " +
        esc(reminder.text) + " → <b>" + esc(operatorById(reminder.recipientId)?.name ?? reminder.recipientId) + "</b></li>",
    )
    .join("");
  return (
    '<div class="report-reminders-wrap" data-report-reminders-block><h2 class="report-title">Напоминания и эскалация</h2>' +
    '<p class="muted">Срок истекает в пределах 72 часов — напоминание исполнителю; просрочено — эскалация руководителю. Одна рассылка в день на обращение.</p>' +
    (items === "" ? '<p class="muted">Напоминаний нет: обращения в запасе, закрыты или без срока.</p>' : '<ol class="report-reminders">' + items + "</ol>") +
    "</div>"
  );
};

export const renderReportPage = (
  report: AppealsReport,
  period: ReportPeriod,
  presetId: string,
  reminders: readonly Reminder[] = [],
): string =>
  '<section class="report" data-report>' +
  renderPrintHeader("Отчёт по обращениям", "состояния сроков на " + day(DEMO_NOW)) +
  '<h1 class="report-heading">Отчёт по обращениям</h1>' +
  '<p class="muted">Период: ' + day(period.from) + " — " + day(period.to) + " · состояния сроков на день демонстрации " + day(DEMO_NOW) + "</p>" +
  '<div class="report-periods" data-report-periods role="group" aria-label="Период отчёта">' +
  REPORT_PRESETS.map(
    (preset) =>
      '<button class="chip' + (preset.id === presetId ? " on" : "") + '" data-report-period="' + preset.id +
      '" aria-pressed="' + String(preset.id === presetId) + '">' + preset.title + "</button>",
  ).join("") +
  '<button class="button" data-report-csv="1">Скачать CSV</button></div>' +
  renderReportSummary(report) +
  renderReportChannels(report) +
  renderReportOverdue(report) +
  renderReportReminders(reminders) +
  '<p class="muted report-note">Выгрузка формируется в браузере, никуда не отправляется. Кто выгружал отчёт — видно в журнале доступа.</p>' +
  "</section>";
