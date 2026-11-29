import { expect, test } from "bun:test";
import { SCREEN_STYLES, ensureScreenStyles, loadedScreenStyles, resetScreenStyles, stylesForRoute } from "../src/web/styles.ts";

test("стили экранов: карта знает только нужные маршруты", () => {
  expect(stylesForRoute("inbox")).toEqual(["appeals.css"]);
  expect(stylesForRoute("report")).toEqual(["appeals.css"]);
  expect(stylesForRoute("appeal")).toEqual(["appeal.css"]);
  for (const route of ["dashboard", "timeline", "model", "incidents", "incident", "chat"] as const) {
    expect(stylesForRoute(route)).toEqual([]);
  }
  expect(Object.keys(SCREEN_STYLES).sort()).toEqual(["appeal", "inbox", "report"]);
});

test("вне браузера подключение завершается и ничего не помечает", async () => {
  resetScreenStyles();
  await ensureScreenStyles("inbox");
  await ensureScreenStyles("appeal");
  await ensureScreenStyles("dashboard");
  expect(loadedScreenStyles()).toEqual([]);
});
