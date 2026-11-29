import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { INBOX_DATA_FILE, serializeInboxData } from "../src/core/inbox-shape.ts";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { SITUATION_DATA_FILE, serializeSituationData } from "../src/data/situation-registry.ts";
import { SITUATION_DATA } from "../src/data/situations.ts";
import { join } from "node:path";

export interface BuildOptions {
  readonly outDir: string;
  readonly minify?: boolean;
  readonly entry?: string;
}

/**
 * Прод-сборка демо для GitHub Pages: вся логика модели запекается в один app.js.
 * Ядро и данные среды не знают, поэтому собираются для browser без полифилов.
 */
export const buildWeb = async (options: BuildOptions): Promise<readonly string[]> => {
  const outDir = options.outDir;
  const entry = options.entry ?? "src/web/main.ts";
  await mkdir(outDir, { recursive: true });

  let result: Awaited<ReturnType<typeof Bun.build>>;
  try {
    result = await Bun.build({
      entrypoints: [entry],
      target: "browser",
      format: "esm",
      minify: options.minify ?? true,
      sourcemap: "none",
    });
  } catch (error) {
    // Bun.build бросает AggregateError на синтаксических и путевых ошибках — переводим в читаемый текст
    const details = error instanceof AggregateError ? error.errors.map((item) => String(item)).join("; ") : String(error);
    throw new Error("сборка не удалась: " + details);
  }
  if (!result.success) {
    throw new Error("сборка не удалась: " + result.logs.map((log) => log.message).join("; "));
  }
  const artifact = result.outputs.find((o) => o.kind === "entry-point") ?? result.outputs[0];
  if (!artifact) throw new Error("сборка не вернула артефактов");
  const bundlePath = join(outDir, "app.js");
  await writeFile(bundlePath, await artifact.text(), "utf8");

  const assets: readonly (readonly [string, string])[] = [
    ["src/web/index.html", "index.html"],
    ["src/web/tokens.css", "tokens.css"],
    ["src/web/components.css", "components.css"],
    ["src/web/shell.css", "shell.css"],
    ["src/web/screens.css", "screens.css"],
    ["src/web/style.css", "style.css"],
    ["src/web/operations.css", "operations.css"],
    ["src/web/matrix.css", "matrix.css"],
    ["src/web/mobile.css", "mobile.css"],
    ["src/web/favicon.svg", "favicon.svg"],
    ["src/web/manifest.webmanifest", "manifest.webmanifest"],
    ["src/web/appeal.css", "appeal.css"],
    ["src/web/appeals.css", "appeals.css"],
    ["src/web/dashboard.css", "dashboard.css"],
    ["src/web/settings.css", "settings.css"],
    ["src/web/history.css", "history.css"],
    ["src/web/feed.css", "feed.css"],
    ["src/web/print.css", "print.css"],
  ];
  // Данные демонстрационного набора отдельным файлом: лежат рядом со страницей и грузятся по требованию.
  const situationsPath = join(outDir, SITUATION_DATA_FILE);
  await writeFile(situationsPath, serializeSituationData(SITUATION_DATA), "utf8");
  const dataPath = join(outDir, INBOX_DATA_FILE);
  await writeFile(dataPath, serializeInboxData(INBOX_APPEALS), "utf8");

  const copied = [bundlePath, dataPath, situationsPath];
  for (const [from, to] of assets) {
    const target = join(outDir, to);
    await copyFile(from, target);
    copied.push(target);
  }

  return copied;
};

if (import.meta.main) {
  const outDir = process.argv[2] ?? "demo";
  const files = await buildWeb({ outDir, minify: true });
  console.log("собрано: " + files.join(", "));
}
