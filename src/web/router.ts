import { HERO_INCIDENT_ID } from "../data/hero.ts";
import type { OrgRepository } from "../core/org/repository.ts";
import { isPeriodLength, type PeriodLength } from "../core/periods.ts";
import type { Story } from "../core/story.ts";
import type { Graph } from "../types.ts";
import { mountChat } from "./chat-view.ts";
import { mountDashboard } from "./dashboard-view.ts";
import { mountIncident } from "./incident-view.ts";
import { mountInbox } from "./inbox-view.ts";
import { mountReport } from "./report-view.ts";
import { mountIncidents } from "./incidents-view.ts";
import { mountModel } from "./model-view.ts";
import { bindShell, initTheme, renderShell } from "./shell.ts";
import { mountAppeal } from "./appeal-view.ts";
import { ensureScreenStyles } from "./styles.ts";
import { mountTimeline } from "./timeline-view.ts";
import { mountFeed } from "./feed-view.ts";
import { mountSettings } from "./settings-view.ts";

export type RouteName = "feed" | "dashboard" | "incidents" | "incident" | "timeline" | "chat" | "model" | "appeal" | "inbox" | "report" | "settings";
export type ViewMode = "gantt";

export interface Route {
  readonly name: RouteName;
  readonly incidentId: string;
  readonly at: string;
  readonly view: ViewMode;
  /** Длина периода обзора (UX-3): 7 или 30 дней. */
  readonly period: PeriodLength;
}

/** Разбор адреса: стартовый экран — обзор, модель живёт по явному #model. */
export const parseRoute = (hash: string): Route => {
  const value = hash.replace(/^#\/?/, "");
  const path = value.split("?")[0] ?? "";
  const query = new URLSearchParams(value.split("?")[1] ?? "");
  const at = query.get("at") ?? "";
  const periodValue = Number(query.get("period") ?? "7");
  const period: PeriodLength = isPeriodLength(periodValue) ? periodValue : 7;
  // Git-граф удалён: единственный вид — диаграмма Ганта, старые ссылки view=git ведут на неё.
  const view: ViewMode = "gantt";
  if (path.startsWith("chat")) {
    return { name: "chat", incidentId: decodeURIComponent(path.slice(4).replace(/^\//, "")), at, view, period };
  }
  if (path.startsWith("timeline")) return { name: "timeline", incidentId: "", at, view, period };
  if (path.startsWith("incident/")) {
    return { name: "incident", incidentId: decodeURIComponent(path.slice("incident/".length)), at, view, period };
  }
  if (path === "appeal") return { name: "appeal", incidentId: "", at, view, period };
  if (path === "inbox") return { name: "inbox", incidentId: "", at, view, period };
  if (path === "report") return { name: "report", incidentId: "", at, view, period };
  if (path === "incidents") return { name: "incidents", incidentId: "", at, view, period };
  if (path === "model") return { name: "model", incidentId: "", at, view, period };
  if (path === "feed") return { name: "feed", incidentId: "", at, view, period };
  if (path === "settings") return { name: "settings", incidentId: "", at, view, period };
  return { name: "dashboard", incidentId: "", at, view, period };
};

export const hrefDashboard = (at = "", period?: PeriodLength): string => {
  const query = new URLSearchParams();
  if (at !== "") query.set("at", at);
  if (period !== undefined && period !== 7) query.set("period", String(period));
  const suffix = query.toString();
  return suffix === "" ? "#dashboard" : "#dashboard?" + suffix;
};
export const hrefIncidents = (at = ""): string => (at === "" ? "#incidents" : "#incidents?at=" + encodeURIComponent(at));
export const hrefIncident = (id: string, at: string): string =>
  "#incident/" + encodeURIComponent(id) + "?at=" + encodeURIComponent(at);
export const hrefTimeline = (at: string, view: ViewMode = "gantt"): string =>
  "#timeline?at=" + encodeURIComponent(at) + "&view=" + view;
export const hrefAppeal = (stream?: "official" | "operational"): string =>
  stream === undefined ? "#appeal" : "#appeal?stream=" + stream;

export const hrefChat = (incidentId: string, at: string): string =>
  "#chat/" + encodeURIComponent(incidentId) + "?at=" + encodeURIComponent(at);

const pageMeta = (route: Route): { readonly title: string; readonly subtitle: string } => {
  if (route.name === "feed") return { title: "Лента", subtitle: "Обращения, требующие внимания" };
  if (route.name === "settings") return { title: "Настройки", subtitle: "Роль, тема, журнал доступа" };
  if (route.name === "dashboard") return { title: "Панель", subtitle: "Сводка на выбранную дату: KPI, внимание, подразделения и сроки" };
  if (route.name === "incidents") return { title: "Обращения", subtitle: "Реестр демонстрационных заявок с фильтрами и поиском" };
  if (route.name === "incident") return { title: "Обращение " + (route.incidentId === "" ? "—" : route.incidentId), subtitle: "Контекст заявки, SLA, участники и подтверждение завершения" };
  if (route.name === "timeline") return { title: "Хронология", subtitle: "Git-граф и диаграмма Ганта на выбранную дату" };
  if (route.name === "chat") return { title: "Переписка", subtitle: "Сценарный просмотр сообщений, только чтение" };
  if (route.name === "appeal") return { title: "Обращение", subtitle: "Два потока: официальное обращение по 59-ФЗ и оперативное сообщение" };
  if (route.name === "inbox") return { title: "Входящие", subtitle: "Единый список обращений из веб-формы и мессенджеров" };
  if (route.name === "report") return { title: "Отчёт", subtitle: "Сводка по каналам и контроль 30-дневного срока официальных обращений" };
  return { title: "Модель процесса", subtitle: "30 узлов, роли, права и SLA" };
};

/** Роутер по хэшу: оболочка перерисовывается, экран монтируется в слот #view. */
export const mountRouter = (graph: Graph, story: Story, org?: OrgRepository): void => {
  const shell = document.querySelector("#shell");
  if (!shell) return;
  initTheme();
  const apply = async (): Promise<void> => {
    const route = parseRoute(location.hash);
    // Стили экрана подключаются и загружаются до отрисовки: иначе первый кадр без оформления.
    await ensureScreenStyles(route.name);
    const meta = pageMeta(route);
    shell.innerHTML = renderShell({ route, title: meta.title, subtitle: meta.subtitle, content: "" });
    bindShell(shell);
    const view = shell.querySelector("#view") as HTMLElement | null;
    if (!view) return;
    if (route.name === "timeline") mountTimeline(view, graph, story, route);
    else if (route.name === "chat") mountChat(view, graph, story, route);
    else if (route.name === "model") mountModel(view, graph);
    else if (route.name === "dashboard") mountDashboard(view, graph, story, route, org); // период берётся из route.period
    else if (route.name === "appeal") mountAppeal(view);
  else if (route.name === "inbox") mountInbox(view);
  else if (route.name === "report") mountReport(view, org);
  else if (route.name === "incidents") mountIncidents(view, graph, story, route, org);
  else if (route.name === "feed") mountFeed(view, graph, story);
  else if (route.name === "settings") mountSettings(view);
    else mountIncident(view, graph, story, route, { org });
  };
  window.addEventListener("hashchange", () => {
    void apply();
  });
  void apply();
};

export { HERO_INCIDENT_ID };
