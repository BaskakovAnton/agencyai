import { expect, test } from "bun:test";
import { checkBudget, LIMITS, WARNING_RATIO } from "../scripts/size-budget.ts";

const input = (over: Record<string, number> = {}) => ({ appGzip: 55, appRaw: 180.8, demoGzip: 90, demoRaw: 262.1, ...over });

test("лимиты заданы и по сжатому весу, и по исходному", () => {
  expect(LIMITS.appJs.gzip).toBe(70);
  expect(LIMITS.appJs.raw).toBe(200);
  expect(LIMITS.demo.gzip).toBe(120);
  expect(LIMITS.demo.raw).toBe(300);
  expect(WARNING_RATIO).toBe(0.9);
});

test("в пределах обоих весов — ни проблем, ни предупреждений", () => {
  const result = checkBudget(input({ appGzip: 40, appRaw: 120, demoGzip: 60, demoRaw: 180 }));
  expect(result.ok).toBe(true);
  expect(result.problems).toEqual([]);
  expect(result.warnings).toEqual([]);
});

test("текущие размеры проходят, но исходный вес близко к пределу — предупреждение", () => {
  const result = checkBudget(input());
  expect(result.ok).toBe(true);
  expect(result.problems).toEqual([]);
  expect(result.warnings.join(" ")).toContain("исходный");
});

test("превышение сжатого веса — ошибка: пользователь скачивает слишком много", () => {
  const result = checkBudget(input({ appGzip: 71 }));
  expect(result.ok).toBe(false);
  expect(result.problems.join(" ")).toContain("сжатый");
  expect(result.problems.join(" ")).toContain("app.js");
});

test("превышение исходного веса — тоже ошибка: репозиторий и сборка не должны пухнуть", () => {
  const overDemo = checkBudget(input({ demoRaw: 301 }));
  expect(overDemo.ok).toBe(false);
  expect(overDemo.problems.join(" ")).toContain("demo");
  expect(overDemo.problems.join(" ")).toContain("исходный");
});

test("ровно на пределе — проходит, но с предупреждением", () => {
  const edge = checkBudget({ appGzip: LIMITS.appJs.gzip, appRaw: LIMITS.appJs.raw, demoGzip: LIMITS.demo.gzip, demoRaw: LIMITS.demo.raw });
  expect(edge.ok).toBe(true);
  expect(edge.problems).toEqual([]);
  expect(edge.warnings.length).toBeGreaterThanOrEqual(2);
});
