/**
 * Лента: обращения, требующие внимания.
 */
import type { Graph } from "../types.ts";
import type { Story } from "../core/story.ts";
import { esc, renderDemoNotice } from "./components.ts";
import { hrefIncident } from "./router.ts";
import { buildFeed, type FeedItem } from "./feed.ts";

const channelIcon = (ch: string): string => {
  const icons: Record<string, string> = { telegram: "✈", vk: "◉", whatsapp: "✆", form: "◻", max: "◆", ok: "◎" };
  return icons[ch] ?? "◻";
};

const cardHtml = (item: FeedItem): string =>
  '<article class="feed-card" data-feed-card="' + esc(item.number) + '">' +
  '<div class="feed-card-head">' +
  "<b>" + esc(item.number) + "</b>" +
  '<span class="feed-channel">' + channelIcon(item.channel) + "</span>" +
  '<span class="feed-status">' + esc(item.status) + "</span>" +
  (item.overdueDays > 0 ? '<span class="feed-badge feed-overdue">просрочено ' + item.overdueDays + " дн.</span>" : "") +
  "</div>" +
  '<div class="feed-card-body">' +
  '<span class="feed-subject">' + esc(item.subject.slice(0, 80)) + "</span>" +
  "</div>" +
  '<a class="button" href="' + hrefIncident(item.number, item.at) + '">Открыть</a>' +
  "</article>";

export const mountFeed = (root: HTMLElement, graph: Graph, story: Story): void => {
  const lastDay = story.days.length === 0 ? "" : story.days[story.days.length - 1] ?? "";
  const items = buildFeed(story.incidents, lastDay, graph);
  if (items.length === 0) {
    root.innerHTML = '<section class="feed" data-feed><p class="muted">Нет обращений, требующих внимания.</p></section>';
    return;
  }
  const overdueItems = items.filter((i) => i.overdueDays > 0);
  const otherItems = items.filter((i) => i.overdueDays === 0);
  const SHOW_LIMIT = 10;
  const overdueSection =
    overdueItems.length > 0
      ? '<h2 class="feed-section-title">Просроченные</h2><div class="feed-list" data-feed-list>' +
        overdueItems.map(cardHtml).join("") +
        "</div>"
      : "";
  const otherSection =
    otherItems.length > 0
      ? '<h2 class="feed-section-title">Остальные</h2><div class="feed-list" data-feed-list>' +
        otherItems.slice(0, SHOW_LIMIT).map(cardHtml).join("") +
        "</div>"
      : "";
  const hidden = otherItems.slice(SHOW_LIMIT);
  const showAllBtn = hidden.length > 0 ? '<button class="button feed-show-all" data-feed-show-all>Показать все (' + items.length + ")</button>" : "";

  root.innerHTML =
    '<section class="feed" data-feed>' +
    renderDemoNotice() +
    overdueSection +
    otherSection +
    showAllBtn +
    "</section>";

  root.addEventListener("click", (event) => {
    const btn = (event.target as Element | null)?.closest<HTMLElement>("[data-feed-show-all]");
    if (!btn) return;
    btn.remove();
    const section = root.querySelector('[data-feed]');
    if (section) section.insertAdjacentHTML("beforeend", hidden.map(cardHtml).join(""));
  });
};
