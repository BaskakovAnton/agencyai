import { expect, test } from "bun:test";
import { checkBudget, LIMITS, WARNING_RATIO } from "../scripts/size-budget.ts";

test("лимиты и порог предупреждения зафиксированы", () => {
  expect(LIMITS.appJs).toBe(190);
  expect(LIMITS.demo).toBe(280);
  expect(WARNING_RATIO).toBe(0.9);
});

test("в пределах лимита и далеко от порога — ни проблем, ни предупреждений", () => {
  const result = checkBudget(100, 150);
  expect(result.ok).toBe(true);
  expect(result.problems).toEqual([]);
  expect(result.warnings).toEqual([]);
});

test("приближение к лимиту даёт предупреждение, но сборка проходит", () => {
  const result = checkBudget(172.4, 252.2);
  expect(result.ok).toBe(true);
  expect(result.problems).toEqual([]);
  expect(result.warnings.length).toBe(2);
  expect(result.warnings[0]).toContain("app.js");
});

test("превышение лимита — проблема, а не предупреждение", () => {
  const over = checkBudget(191, 250);
  expect(over.ok).toBe(false);
  expect(over.problems.join(" ")).toContain("app.js");
  const overDemo = checkBudget(180, 281);
  expect(overDemo.ok).toBe(false);
  expect(overDemo.problems.join(" ")).toContain("demo");
});

test("ровно на лимите — ещё проходит, но с предупреждением", () => {
  const edge = checkBudget(LIMITS.appJs, LIMITS.demo);
  expect(edge.ok).toBe(true);
  expect(edge.problems).toEqual([]);
  expect(edge.warnings.length).toBe(2);
});
