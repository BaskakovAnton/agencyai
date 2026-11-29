import { HERO_INCIDENT_ID } from "../data/hero.ts";
import type { Route, RouteName } from "./router.ts";

export interface NavItem {
  readonly id: RouteName;
  readonly label: string;
  readonly href: string;
}

/** Разделы приложения. Адреса заданы строками, чтобы не плодить циклические импорты. */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: "feed", label: "Лента", href: "#feed" },
  { id: "dashboard", label: "Панель", href: "#dashboard" },
  { id: "inbox", label: "Обращения", href: "#inbox" },
  { id: "settings", label: "Настройки", href: "#settings" },
  { id: "timeline", label: "Хронология", href: "#timeline" },
];

/** Карточка обращения подсвечивает раздел «Обращения». */
export const activeNav = (route: Route): RouteName => (route.name === "incident" ? "inbox" : route.name === "feed" || route.name === "settings" ? route.name : route.name);

export const renderNav = (route: Route): string => {
  const active = activeNav(route);
  const items = NAV_ITEMS.map(
    (item) =>
      '<a class="nav-item nav-link' + (item.id === active ? " on active" : "") + '" data-nav="' + item.id + '" href="' + item.href + '"' +
      (item.id === active ? ' aria-current="page"' : "") + ">" + item.label + "</a>",
  ).join("");
  return '<nav class="nav" aria-label="Разделы">' + items + "</nav>";
};
