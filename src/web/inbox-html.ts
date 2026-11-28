import { formatDay } from "../core/timeline.ts";
import { CHANNEL_TITLES, STATUS_TITLES, STATUS_TONES, type AppealStatus, type AppealStream, type ChannelId } from "../core/intake.ts";
import { inboxCounts, type InboxAppeal, type InboxFilter } from "../data/inbox-demo.ts";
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

export const renderInboxSummary = (items: readonly InboxAppeal[]): string => {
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

export const renderInboxFilters = (filter: InboxFilter): string => {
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

export const renderInboxList = (items: readonly InboxAppeal[]): string => {
  if (items.length === 0) return renderEmptyState("Ничего не найдено по выбранным фильтрам", " data-inbox-list", "⌕");
  const rows = items
    .map((item) => {
      const due = item.stream === "official" && item.dueAt !== "" ? " · срок до " + formatDay(item.dueAt.slice(0, 10)) : "";
      const who = item.assignee === "" ? "не назначено" : item.assignee;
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
        "</article>"
      );
    })
    .join("");
  return '<div class="inbox-list" data-inbox-list>' + rows + "</div>";
};
