import { formatDay, formatStamp } from "../core/timeline.ts";
import { CHANNEL_TITLES, STATUS_TITLES, STATUS_TONES, type AppealStatus, type AppealStream, type ChannelId } from "../core/intake.ts";
import { availableActions } from "../core/appeal-actions.ts";
import type { AppealRecord, IntakeStore } from "../core/intake.ts";
import { can } from "../core/rights.ts";
import { OPERATORS, operatorById, seesAllAppeals, type Operator } from "../core/access.ts";
import { renderPrintHeader } from "./report-html.ts";
import type { AuditEntry } from "../core/audit.ts";
import { inboxCounts, type InboxDataAppeal, type InboxDataFilter } from "../core/inbox-shape.ts";
import { esc, renderBadge, renderEmptyState } from "./components.ts";

/** Входящие: единый список обращений из всех каналов с текстовыми бейджами. */
const CHANNELS = Object.keys(CHANNEL_TITLES) as ChannelId[];
const STREAMS: readonly AppealStream[] = ["official", "operational"];
const STATUSES = Object.keys(STATUS_TITLES) as AppealStatus[];

const STREAM_TITLES: Readonly<Record<AppealStream, string>> = { official: "Официальное", operational: "Оперативное" };
const STREAM_TONES: Readonly<Record<AppealStream, "blue" | "gray">> = { official: "blue", operational: "gray" };
const STREAM_FILTER_TITLES: Readonly<Record<AppealStream, string>> = { official: "Официальные", operational: "Оперативные" };

const chip = (group: string, value: string, label: string, active: boolean): string =>
  '<button class="chip' + (active ? " on" : "") + '" data-inbox-filter="' + group + '" data-inbox-value="' + value +
  '" aria-pressed="' + String(active) + '">' + label + "</button>";

export const renderInboxSummary = (items: readonly InboxDataAppeal[]): string => {
  const counts = inboxCounts(items);
  const channels = CHANNELS.filter((channel) => counts.byChannel[channel] > 0)
    .map((channel) => CHANNEL_TITLES[channel] + " — " + counts.byChannel[channel])
    .join(" · ");
  return (
    '<div class="inbox-summary" data-inbox-summary>' +
    '<h1 class="inbox-title">Входящие</h1>' +
    '<p class="muted">Всего ' + counts.total + " · официальных " + counts.byStream.official +
    " · оперативных " + counts.byStream.operational + "</p>" +
    '<p class="muted">' + channels + "</p></div>"
  );
};

export const renderInboxFilters = (filter: InboxDataFilter): string => {
  const row = (group: "channel" | "stream" | "status", allLabel: string, values: readonly { value: string; label: string }[]): string =>
    '<div class="inbox-filter-row" role="group" aria-label="' + allLabel + '">' +
    chip(group, "", allLabel, filter[group] === undefined) +
    values.map((item) => chip(group, item.value, item.label, filter[group] === item.value)).join("") +
    "</div>";
  return (
    '<div class="inbox-filters" data-inbox-filters>' +
    row("channel", "Все каналы", CHANNELS.map((channel) => ({ value: channel, label: CHANNEL_TITLES[channel] }))) +
    row("stream", "Все потоки", STREAMS.map((stream) => ({ value: stream, label: STREAM_FILTER_TITLES[stream] }))) +
    row("status", "Все статусы", STATUSES.map((status) => ({ value: status, label: STATUS_TITLES[status] }))) +
    "</div>"
  );
};

export const renderInboxList = (items: readonly InboxDataAppeal[], operator?: Operator, store?: IntakeStore | null): string => {
  if (items.length === 0) return renderEmptyState("Ничего не найдено по выбранным фильтрам", " data-inbox-list", "⌕");
  const rows = items
    .map((item) => {
      const due = item.stream === "official" && item.dueAt !== "" ? " · срок до " + formatDay(item.dueAt.slice(0, 10)) : "";
      const who = item.assignee === "" ? "не назначено" : (operatorById(item.assignee)?.name ?? item.assignee);
      return (
        '<article class="inbox-row" data-inbox-row="' + item.publicNumber + '">' +
        '<div class="inbox-row-head">' +
        renderBadge(CHANNEL_TITLES[item.channel], "gray") +
        renderBadge(STREAM_TITLES[item.stream], STREAM_TONES[item.stream]) +
        renderBadge(STATUS_TITLES[item.status], STATUS_TONES[item.status]) +
        "<b>" + item.publicNumber + "</b>" +
        '<span class="inbox-meta">' + formatDay(item.receivedAt.slice(0, 10)) + due + "</span></div>" +
        '<div class="inbox-subject">' + esc(item.subject) + "</div>" +
        '<div class="inbox-meta">' + esc(item.citizen) + " · исполнитель: " + esc(who) + "</div>" +
        (operator === undefined || store === undefined || store === null
          ? ""
          : (() => {
              const record = store.appeals.find((entry) => entry.publicNumber === item.publicNumber);
              return record === undefined ? "" : renderAppealActions(operator, record);
            })()) +
        "</article>"
      );
    })
    .join("");
  return (
    '<div class="inbox-list" data-inbox-list>' +
    renderPrintHeader("Входящие", "обращений: " + items.length) +
    rows +
    "</div>"
  );
};

/** Переключатель оператора: от него зависят видимость и права. */
export const renderInboxOperators = (currentId: string): string =>
  '<div class="inbox-operators" data-inbox-operators role="group" aria-label="Оператор">' +
  '<span class="hint">Оператор:</span>' +
  OPERATORS.map(
    (operator) =>
      '<button class="chip' + (operator.id === currentId ? " on" : "") + '" data-inbox-operator="' + operator.id +
      '" aria-pressed="' + String(operator.id === currentId) + '">' + operator.name + "</button>",
  ).join("") +
  "</div>";

/** Подпись, что именно видит текущий оператор. */
export const renderInboxNotice = (operator: Operator, count: number): string =>
  '<p class="inbox-notice" data-inbox-notice>' +
  (seesAllAppeals(operator)
    ? "Руководитель видит все обращения: " + count + "."
    : "Помощник видит только назначенные ему обращения: " + count + ".") +
  "</p>";

/** Журнал доступа: показывается только руководителю, записи — от новых к старым. */
export const renderInboxAudit = (operator: Operator, entries: readonly AuditEntry[]): string => {
  if (!can(operator.role, "read_audit")) return "";
  const rows = entries.length === 0
    ? '<li class="muted">Записей пока нет</li>'
    : entries.slice(-8).reverse().map(
        (entry) =>
          "<li>" + formatStamp(entry.at) + " · " + (operatorById(entry.actorId)?.name ?? entry.actorId) + " · " +
          entry.action + (entry.entityId === "" ? "" : " · " + entry.entityId) + "</li>",
      ).join("");
  return '<section class="inbox-audit" data-inbox-audit><h2 class="inbox-audit-title">Журнал доступа</h2><ol>' + rows + "</ol></section>";
};

/** Действия карточки: доступные — кнопками, недоступные — причиной словами (R-U2). */
export const renderAppealActions = (operator: Operator, appeal: AppealRecord): string => {
  const actions = availableActions(operator, appeal);
  const allowed = actions.filter((item) => item.allowed);
  if (allowed.length === 0) {
    const reason = actions[0]?.reason ?? "Действий нет.";
    return '<div class="appeal-actions-row" data-appeal-actions="' + esc(appeal.publicNumber) + '"><span class="inbox-meta">' + esc(reason) + "</span></div>";
  }
  return (
    '<div class="appeal-actions-row" data-appeal-actions="' + esc(appeal.publicNumber) + '">' +
    allowed
      .map(
        (item) =>
          '<button class="button appeal-action" data-appeal-action="' + item.action + '" data-appeal-number="' +
          esc(appeal.publicNumber) + '">' + item.title + "</button>",
      )
      .join("") +
    "</div>"
  );
};
