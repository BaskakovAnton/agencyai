/**
 * Стили экранов грузятся по маршруту, а не все сразу.
 * Базовый слой остаётся в разметке (без него страница не отрисуется), остальное подключается
 * перед отрисовкой экрана — и роутер ждёт загрузку, иначе первый кадр будет без оформления.
 */
import type { RouteName } from "./router.ts";

export const SCREEN_STYLES: Readonly<Partial<Record<RouteName, readonly string[]>>> = {
  appeal: ["appeal.css"],
  inbox: ["appeals.css"],
  report: ["appeals.css"],
  feed: ["feed.css"],
  settings: ["settings.css"],
  dashboard: ["dashboard.css"],
  incident: ["history.css"],
};

export const stylesForRoute = (route: RouteName): readonly string[] => SCREEN_STYLES[route] ?? [];

const loaded = new Set<string>();

export const ensureScreenStyles = async (route: RouteName): Promise<void> => {
  const files = stylesForRoute(route);
  if (files.length === 0 || typeof document === "undefined") return;
  const waits: Promise<void>[] = [];
  for (const file of files) {
    if (loaded.has(file)) continue;
    loaded.add(file);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "./" + file;
    link.dataset.screenStyle = file;
    waits.push(
      new Promise<void>((resolve) => {
        link.addEventListener("load", () => resolve(), { once: true });
        link.addEventListener("error", () => resolve(), { once: true });
      }),
    );
    document.head.append(link);
  }
  await Promise.all(waits);
};

export const resetScreenStyles = (): void => {
  loaded.clear();
};

export const loadedScreenStyles = (): readonly string[] => [...loaded];
