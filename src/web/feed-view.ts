/**
 * Лента: обращения, требующие внимания.
 */
import type { Graph } from "../types.ts";
import type { Story } from "../core/story.ts";
import { esc, renderDemoNotice } from "./components.ts";
import { hrefIncident } from "./router.ts";
import { buildFeed } from "./feed.ts";

export const mountFeed = (root: HTMLElement, graph: Graph, story: Story): void => {
  const lastDay = story.days.length === 0 ? '' : story.days[story.days.length - 1] ?? '';
  const items = buildFeed(story.incidents, lastDay);
  if (items.length === 0) {
    root.innerHTML = '<section class="feed" data-feed><h1 class="feed-title">Лента</h1><p class="muted">Нет обращений, требующих внимания.</p></section>';
    return;
  }
  const rows = items.map((item) => {
    const overdue = item.overdueDays > 0 ? '<span class="feed-badge feed-overdue">просрочено ' + item.overdueDays + ' дн.</span>' : '';
    return '<article class="feed-card" data-feed-card="' + esc(item.number) + '">' +
      '<div class="feed-card-head">' +
      '<b>' + esc(item.number) + '</b>' +
      '<span class="feed-status">' + esc(item.status) + '</span>' +
      overdue +
      '</div>' +
      '<div class="feed-card-body">' +
      '<span class="feed-subject">' + esc(item.subject.slice(0, 80)) + '</span>' +
      '</div>' +
      '<a class="button" href="' + hrefIncident(item.number, item.at) + '">Открыть</a>' +
      '</article>';
  }).join('');
  root.innerHTML = '<section class="feed" data-feed><h1 class="feed-title">Лента</h1>' + renderDemoNotice() + '<div class="feed-list">' + rows + '</div></section>';
};
