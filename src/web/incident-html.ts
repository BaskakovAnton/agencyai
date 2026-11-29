import { formatDay } from "../core/timeline.ts";
import { hrefChat, hrefIncidents } from "./router.ts";
import { esc, renderBadge, renderEmptyState, renderPanel, renderReadOnlyNotice } from "./components.ts";
import { confirmationBlock } from "./incident-confirmation.ts";
import type { IncidentView } from "./incident.ts";
import { participantsBlock } from "./incident-org.ts";
import { linksBlock } from "./incident-actor.ts";
import { transfersBlock } from "./incident-transfers.ts";

const daySelect = (days: readonly string[], day: string): string =>
  '<label class="hint">Срез: <select data-day-select aria-label="Дата среза">' +
  days.map((value) => '<option value="' + value + '"' + (value === day ? " selected" : "") + ">" + formatDay(value) + "</option>").join("") +
  "</select></label>";

export interface IncidentRenderOptions {
  readonly historical?: boolean;
}

const factsBlock = (view: IncidentView): string =>
  '<div class="detail-facts">' +
  view.facts
    .map((fact) =>
      '<div class="fact"><span class="fact-label">' + esc(fact.label) + '<span class="fact-value">' + esc(fact.value) + "</span></span></div>")
    .join("") +
  "</div>";

const slaBlock = (view: IncidentView): string => {
  const tone = view.slaTone === "red" ? ' data-tone="red"' : view.slaTone === "amber" ? ' data-tone="amber"' : "";
  return '<div class="sla-block">' +
    '<span class="fact-label">Фаза: ' + view.phase + '</span>' +
    '<span class="fact-value"' + tone + '>' + esc(view.slaBig) + "</span>" +
    '<span class="fact-caption">' + esc(view.slaNote) + "</span></div>";
};

const historyBlock = (view: IncidentView): string =>
  view.steps.length === 0
    ? renderEmptyState("История пуста")
    : '<ul class="step-list">' +
      view.steps.map((step, index) => {
        const isCurrent = index === view.steps.length - 1 && !step.fromHistory;
        return '<li class="step' + (isCurrent ? ' current"' : '"') + '>' +
        '<span class="step-mark"></span>' +
        '<span class="step-title">' + esc(step.nodeTitle) + "</span>" +
        '<span class="step-caption">' + esc(step.caption) + "</span></li>";
      }).join("") +
      "</ul>";

const chatBlock = (view: IncidentView, day: string): string => {
  if (view.chatMessages && view.chatMessages.length > 0) {
    return view.chatMessages.map((msg) =>
      '<div class="chat-msg" style="padding:6px 0;border-bottom:1px solid var(--color-border)"><b>' + esc(msg.role) + '</b> <span class="muted">' + esc(msg.at ?? '') + '</span><p style="margin:2px 0 0">' + esc(msg.text) + '</p></div>'
    ).join('');
  }
  return '<p class="muted">Просмотр переписки доступен на <a href="' + hrefChat(view.id, day) + '">отдельной странице</a>.</p>';
};

export const renderIncident = (
  view: IncidentView,
  day: string,
  days: readonly string[],
  options: IncidentRenderOptions = {},
): string => {
  const tabs = '<div class="incident-tabs" data-incident-tabs role="tablist">' +
    '<button class="incident-tab on" data-incident-tab="main" role="tab" aria-selected="true">Основное</button>' +
    '<button class="incident-tab" data-incident-tab="history" role="tab" aria-selected="false">История</button>' +
    '<button class="incident-tab" data-incident-tab="chat" role="tab" aria-selected="false">Переписка</button></div>';

  // Вкладка Основное — 2 колонки
  const mainTab =
    '<div class="detail-grid" data-incident-tab-content="main">' +
    "<div>" +
    '<div class="section-gap">' +
    renderPanel({
      title: view.title,
      subtitle: view.category + " · создано " + view.createdLabel,
      actions: renderBadge(view.priorityTitle, view.priorityTone),
      body: '<div class="case-id">' + view.caseLabel + "</div>" + factsBlock(view) +
        '<div class="section-gap"><div class="fact-label">Описание</div><p class="muted">' + esc(view.description) + "</p></div>" +
        renderReadOnlyNotice("Режим демонстрации: сведения доступны только для просмотра"),
    }) +
    "</div>" +
    '<div class="section-gap" data-transfers-block>' + transfersBlock(view.transfers) + "</div>" +
    "</div>" +
    "<div>" +
    '<div data-sla>' + renderPanel({ title: "Контроль SLA", body: slaBlock(view) }) + "</div>" +
    (view.orgSummary === null ? "" : '<div class="section-gap" data-org-confirmation>' + confirmationBlock(view, options.historical === true, day) + "</div>") +
    '<div class="section-gap">' + renderPanel({ title: "Участники", body: participantsBlock(view) }) + "</div>" +
    '<div class="section-gap" data-links>' + renderPanel({ title: "Связанные представления", body: linksBlock(view, day) }) + "</div>" +
    "</div></div>";

  // Вкладка История — 1 колонка
  const historyTab =
    '<div class="detail-grid" data-incident-tab-content="history" hidden>' +
    '<div style="grid-column: 1 / -1">' +
    '<div class="section-gap">' +
    renderPanel({ title: "История прохождения", subtitle: "Полный список событий", body: historyBlock(view) }) +
    "</div></div></div>";

  // Вкладка Переписка — 1 колонка
  const chatTab =
    '<div class="detail-grid" data-incident-tab-content="chat" hidden>' +
    '<div style="grid-column: 1 / -1">' +
    '<div class="section-gap">' +
    renderPanel({ title: "Переписка", subtitle: "Сообщения по обращению", body: chatBlock(view, day) }) +
    "</div></div></div>";

  return '<section class="incident-detail" data-incident-detail data-incident="' + view.id + '">' +
    '<div class="toolbar">' + daySelect(days, day) + '<span class="grow"></span><a class="panel-link" href="' + hrefIncidents(day) + '">Все обращения →</a></div>' +
    tabs + mainTab + historyTab + chatTab +
    "</section>";
};

export const renderIncidentMissing = (ref: string, day: string, days: readonly string[]): string =>
  '<section class="incident-detail" data-incident-missing>' +
  '<div class="toolbar">' + daySelect(days, day) + "</div>" +
  renderEmptyState("Заявка «" + ref + "» не найдена в демонстрационной модели.", "", "⚠") +
  '<p class="section-gap"><a class="button" href="' + hrefIncidents(day) + '">Вернуться к списку обращений</a></p></section>';
