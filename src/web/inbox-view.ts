import { inboxFiltered, type InboxFilter } from "../data/inbox-demo.ts";
import { renderInboxFilters, renderInboxList, renderInboxSummary } from "./inbox-html.ts";

/** Экран «Входящие»: фильтры по каналу, потоку и статусу на демонстрационном наборе. */
export const mountInbox = (root: HTMLElement): void => {
  let filter: InboxFilter = {};

  const paint = (): void => {
    const items = inboxFiltered(filter);
    root.innerHTML =
      '<section class="inbox" data-inbox>' +
      renderInboxSummary(items) +
      renderInboxFilters(filter) +
      renderInboxList(items) +
      '<p class="muted inbox-note">Прототип: записи демонстрационные. Приём ведёт заглушка <code>bun run api:serve</code>, ' +
      "каналы — веб-форма, ВКонтакте, Одноклассники, MAX, Telegram, WhatsApp.</p></section>";
  };

  root.addEventListener("click", (event) => {
    const target = (event.target as Element | null)?.closest<HTMLElement>("[data-inbox-filter]");
    if (target === null || target === undefined) return;
    const group = target.dataset.inboxFilter as "channel" | "stream" | "status";
    const value = target.dataset.inboxValue ?? "";
    filter = { ...filter, [group]: value === "" ? undefined : value };
    paint();
  });

  paint();
};
