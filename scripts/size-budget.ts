/**
 * Бюджет размера сборки. Меряем то, что действительно важно:
 *  - app.js — сжатый вес (что скачивает пользователь) и исходный (защита репозитория);
 *  - первый экран — бандл плюс стили и разметка, без которых экран не отрисуется;
 *  - общий объём demo печатается справочно: данные грузятся по требованию, поэтому
 *    наказывать за него нельзя — иначе ленивая загрузка выглядит как ухудшение.
 * Оба предела жёсткие; приближение к любому (≥90%) даёт предупреждение, но сборку не роняет.
 */
import { readdir, stat, readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

export const LIMITS = {
  appJs: { gzip: 70, raw: 200 },
  firstLoad: { gzip: 90, raw: 270 },
} as const;

export const WARNING_RATIO = 0.9;

/** Файлы, которые нужны для первого экрана: стили для печати в него не входят. */
export const FIRST_LOAD_CSS = ["tokens.css", "components.css", "shell.css", "screens.css", "style.css", "operations.css", "matrix.css", "mobile.css", "appeal.css"];

export interface BudgetInput {
  readonly appGzip: number;
  readonly appRaw: number;
  readonly firstGzip: number;
  readonly firstRaw: number;
  readonly demoRaw: number;
}

export interface BudgetCheck {
  readonly ok: boolean;
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
  readonly info: readonly string[];
}

/** Чистая проверка порогов: её и держат тесты, отдельно от чтения файлов. */
export const checkBudget = (input: BudgetInput): BudgetCheck => {
  const problems: string[] = [];
  const warnings: string[] = [];
  const metrics: readonly (readonly [string, string, number, number])[] = [
    ["app.js", "сжатый", input.appGzip, LIMITS.appJs.gzip],
    ["app.js", "исходный", input.appRaw, LIMITS.appJs.raw],
    ["первый экран", "сжатый", input.firstGzip, LIMITS.firstLoad.gzip],
    ["первый экран", "исходный", input.firstRaw, LIMITS.firstLoad.raw],
  ];
  for (const [name, kind, value, limit] of metrics) {
    const ratio = value / limit;
    const label = name + ", " + kind + " вес";
    if (ratio > 1) problems.push(label + ": " + value + " КБ > " + limit + " КБ");
    else if (ratio >= WARNING_RATIO) {
      warnings.push(label + " " + value + " КБ — запас " + Math.round((1 - ratio) * 100) + "% до предела " + limit + " КБ");
    }
  }
  return {
    ok: problems.length === 0,
    problems,
    warnings,
    info: ["demo " + input.demoRaw + " КБ — данные грузятся по требованию, поэтому общий объём справочный, а не предел"],
  };
};

const kb = (bytes: number): number => Math.round((bytes / 1024) * 10) / 10;

const appBytes = await readFile("demo/app.js");
const appGzip = gzipSync(appBytes).length;
let firstRaw = appBytes.length;
let firstGzip = appGzip;
firstRaw += (await readFile("demo/index.html")).length;
firstGzip += gzipSync(await readFile("demo/index.html")).length;
for (const name of FIRST_LOAD_CSS) {
  const bytes = await readFile("demo/" + name);
  firstRaw += bytes.length;
  firstGzip += gzipSync(bytes).length;
}

let demoRaw = 0;
for (const file of await readdir("demo")) {
  const info = await stat("demo/" + file);
  if (info.isFile()) demoRaw += info.size;
}

const result = checkBudget({
  appGzip: kb(appGzip),
  appRaw: kb(appBytes.length),
  firstGzip: kb(firstGzip),
  firstRaw: kb(firstRaw),
  demoRaw: kb(demoRaw),
});
console.log(
  "app.js: " + kb(appBytes.length) + " КБ (сжатый " + kb(appGzip) + " КБ); первый экран: " + kb(firstRaw) +
    " КБ (сжатый " + kb(firstGzip) + " КБ)",
);
console.log(
  "пределы: app.js " + LIMITS.appJs.raw + " / " + LIMITS.appJs.gzip + " КБ, первый экран " + LIMITS.firstLoad.raw +
    " / " + LIMITS.firstLoad.gzip + " КБ (исходный / сжатый)",
);
for (const line of result.info) console.log(line);
for (const warning of result.warnings) console.warn("предупреждение бюджета: " + warning);
if (!result.ok) {
  console.error(
    "бюджет размера превышен: " + result.problems.join("; ") +
      "; осознанно поднимите пределы в scripts/size-budget.ts и отметьте это в docs/journal.md с замером состава",
  );
  process.exit(1);
}
