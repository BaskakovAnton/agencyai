/**
 * Бюджет размера сборки. Меряем два веса:
 *  - сжатый (gzip) — столько реально скачивает пользователь: GitHub Pages отдаёт app.js с Content-Encoding: gzip
 *    (проверено 28.11.2026: 180.8 КБ исходных против 55.5 КБ по сети; brotli Pages не отдаёт);
 *  - исходный — защита репозитория и сборки от бесконтрольного роста.
 * Оба предела жёсткие; приближение к любому (≥90%) даёт предупреждение, но сборку не роняет.
 * Поднимать пределы можно только осознанно: замер состава бандла и запись причины в docs/journal.md.
 */
import { readdir, stat, readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

export const LIMITS = {
  appJs: { gzip: 70, raw: 200 },
  demo: { gzip: 120, raw: 300 },
} as const;

export const WARNING_RATIO = 0.9;

export interface BudgetInput {
  readonly appGzip: number;
  readonly appRaw: number;
  readonly demoGzip: number;
  readonly demoRaw: number;
}

export interface BudgetCheck {
  readonly ok: boolean;
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
}

/** Чистая проверка порогов: её и держат тесты, отдельно от чтения файлов. */
export const checkBudget = (input: BudgetInput): BudgetCheck => {
  const problems: string[] = [];
  const warnings: string[] = [];
  const metrics: readonly (readonly [string, string, number, number])[] = [
    ["app.js", "сжатый", input.appGzip, LIMITS.appJs.gzip],
    ["app.js", "исходный", input.appRaw, LIMITS.appJs.raw],
    ["demo", "сжатый", input.demoGzip, LIMITS.demo.gzip],
    ["demo", "исходный", input.demoRaw, LIMITS.demo.raw],
  ];
  for (const [name, kind, value, limit] of metrics) {
    const ratio = value / limit;
    const label = name + ", " + kind + " вес";
    if (ratio > 1) problems.push(label + ": " + value + " КБ > " + limit + " КБ");
    else if (ratio >= WARNING_RATIO) {
      warnings.push(label + " " + value + " КБ — запас " + Math.round((1 - ratio) * 100) + "% до предела " + limit + " КБ");
    }
  }
  return { ok: problems.length === 0, problems, warnings };
};

const kb = (bytes: number): number => Math.round((bytes / 1024) * 10) / 10;

const appBytes = await readFile("demo/app.js");
let demoRaw = 0;
let demoGzip = 0;
for (const file of await readdir("demo")) {
  const info = await stat("demo/" + file);
  if (!info.isFile()) continue;
  const bytes = await readFile("demo/" + file);
  demoRaw += info.size;
  demoGzip += gzipSync(bytes).length;
}

const result = checkBudget({
  appGzip: kb(gzipSync(appBytes).length),
  appRaw: kb(appBytes.length),
  demoGzip: kb(demoGzip),
  demoRaw: kb(demoRaw),
});
console.log(
  "app.js: " + kb(appBytes.length) + " КБ (сжатый " + kb(gzipSync(appBytes).length) + " КБ), demo: " +
    kb(demoRaw) + " КБ (сжатый " + kb(demoGzip) + " КБ)",
);
console.log(
  "пределы: app.js " + LIMITS.appJs.raw + " / " + LIMITS.appJs.gzip + " КБ, demo " + LIMITS.demo.raw + " / " + LIMITS.demo.gzip + " КБ (исходный / сжатый)",
);
for (const warning of result.warnings) console.warn("предупреждение бюджета: " + warning);
if (!result.ok) {
  console.error(
    "бюджет размера превышен: " + result.problems.join("; ") +
      "; осознанно поднимите пределы в scripts/size-budget.ts и отметьте это в docs/journal.md с замером состава",
  );
  process.exit(1);
}
