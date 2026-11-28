import { expect, test } from "bun:test";
import { checkBudget, LIMITS, WARNING_RATIO } from "../scripts/size-budget.ts";

const input = (over: Record<string, number> = {}) => ({
  appGzip: 53.2,
  appRaw: 168.7,
  firstGzip: 74,
  firstRaw: 231,
  demoRaw: 280.6,
  ...over,
});

test("пределы заданы для бандла и первого экрана", () => {
  expect(LIMITS.appJs.gzip).toBe(70);
  expect(LIMITS.appJs.raw).toBe(200);
  expect(LIMITS.firstLoad.gzip).toBe(90);
  expect(LIMITS.firstLoad.raw).toBe(270);
  expect(WARNING_RATIO).toBe(0.9);
});

test("текущие размеры проходят без предупреждений", () => {
  const result = checkBudget(input());
  expect(result.ok).toBe(true);
  expect(result.problems).toEqual([]);
  expect(result.warnings).toEqual([]);
});

test("объём demo печатается, но не роняет сборку: данные грузятся по требованию", () => {
  const result = checkBudget(input({ demoRaw: 999 }));
  expect(result.ok).toBe(true);
  expect(result.warnings.join(" ")).not.toContain("demo");
  expect(checkBudget(input()).info.join(" ")).toContain("demo");
});

test("первый экран важнее общего объёма: превышение ловит ошибку", () => {
  const result = checkBudget(input({ firstGzip: 91 }));
  expect(result.ok).toBe(false);
  expect(result.problems.join(" ")).toContain("первый экран");
  const heavy = checkBudget(input({ firstRaw: 271 }));
  expect(heavy.ok).toBe(false);
  expect(heavy.problems.join(" ")).toContain("первый экран");
});

test("бандл по-прежнему под пределом: превышение — ошибка с причиной", () => {
  const result = checkBudget(input({ appRaw: 201 }));
  expect(result.ok).toBe(false);
  expect(result.problems.join(" ")).toContain("app.js");
  const near = checkBudget(input({ appRaw: 185 }));
  expect(near.ok).toBe(true);
  expect(near.warnings.join(" ")).toContain("app.js");
});
