/**
 * Бюджет размера сборки: сторож против бесконтрольного роста.
 * Политика: превышение — ошибка сборки; приближение к лимиту (≥90%) — предупреждение,
 * чтобы решение о лимите принималось заранее, а не в момент падения CI.
 * Поднимать лимит можно только осознанно: строка в docs/journal.md с замером состава.
 */
import { readdir, stat } from "node:fs/promises";

export const LIMITS = { appJs: 190, demo: 280 } as const;
export const WARNING_RATIO = 0.9;

export interface BudgetCheck {
  readonly ok: boolean;
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
}

const kb = (bytes: number): number => Math.round((bytes / 1024) * 10) / 10;

/** Чистая проверка порогов: её и держат тесты, отдельно от чтения файлов. */
export const checkBudget = (appKb: number, demoKb: number): BudgetCheck => {
  const problems: string[] = [];
  const warnings: string[] = [];
  const entries: readonly (readonly [string, number, number])[] = [
    ["app.js", appKb, LIMITS.appJs],
    ["demo", demoKb, LIMITS.demo],
  ];
  for (const [name, value, limit] of entries) {
    const ratio = value / limit;
    if (ratio > 1) problems.push(name + " " + value + " КБ > " + limit + " КБ");
    else if (ratio >= WARNING_RATIO) warnings.push(name + " " + value + " КБ — запас " + Math.round((1 - ratio) * 100) + "% до лимита " + limit + " КБ");
  }
  return { ok: problems.length === 0, problems, warnings };
};

const files = await readdir("demo");
const appSize = (await stat("demo/app.js")).size;
let demoSize = 0;
for (const file of files) demoSize += (await stat("demo/" + file)).size;

const appKb = kb(appSize);
const demoKb = kb(demoSize);
const result = checkBudget(appKb, demoKb);
console.log("app.js: " + appKb + " КБ (лимит " + LIMITS.appJs + "), demo: " + demoKb + " КБ (лимит " + LIMITS.demo + ")");
for (const warning of result.warnings) console.warn("предупреждение бюджета: " + warning);
if (!result.ok) {
  console.error("бюджет размера превышен: " + result.problems.join(", ") + "; осознанно поднимите лимит в scripts/size-budget.ts и отметьте это в docs/journal.md с замером состава");
  process.exit(1);
}
