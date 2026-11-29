import { buildAppealsReport, reportToCsv, type ReportAppeal } from "../core/appeals-report.ts";
import { toReportAppeals, type InboxDataAppeal } from "../core/inbox-shape.ts";
import type { OrgRepository } from "../core/org/repository.ts";
import { buildReminders } from "../core/reminders.ts";
import { REPORT_PRESETS, renderReportPage } from "./report-html.ts";
import { createIndexedDbBackend, exportState, importState, renderLocalDataPanel, resetState, saveCurrentState } from "./local-data.ts";
import { resolveInboxSource, SOURCE_TITLES, type InboxSource } from "./inbox-source.ts";

/** Экран «Отчёт»: сводка, сроки и локальные данные. Набор грузится файлом, а не из бандла. */
export const mountReport = (root: HTMLElement, org?: OrgRepository): void => {
  let presetId = "2026-01";
  let localMessage = "Состояние ещё не сохранялось.";
  let savedAt = "";
  const backend = createIndexedDbBackend();
  let items: readonly InboxDataAppeal[] | null = null;
  let failure = "";
  let source: InboxSource = "demo";

  const presetOf = () => REPORT_PRESETS.find((preset) => preset.id === presetId) ?? (REPORT_PRESETS[0] as (typeof REPORT_PRESETS)[number]);
  const appealsOf = (source: readonly InboxDataAppeal[]): readonly ReportAppeal[] => toReportAppeals(source);

  // Рабочее пространство берём у репозитория: снимок должен хранить и орг-модель (пункт 4, подпункт 1).
  const workspaceText = (): string => {
    if (org === undefined) return "";
    try {
      return JSON.stringify(org.load());
    } catch {
      return "";
    }
  };
  const restoreWorkspace = (text: string): string => {
    if (text === "") return "";
    if (org === undefined) return " Рабочее пространство в файле есть, но репозиторий недоступен.";
    try {
      org.save(JSON.parse(text) as ReturnType<OrgRepository["load"]>);
      return " Рабочее пространство восстановлено.";
    } catch {
      return " Рабочее пространство в файле не удалось прочитать.";
    }
  };

  const paint = (): void => {
    if (failure !== "") {
      root.innerHTML = '<section class="report" data-report><h1 class="report-heading">Отчёт по обращениям</h1><p class="muted" data-report-error>' + failure + "</p></section>";
      return;
    }
    if (items === null) {
      root.innerHTML = '<section class="report" data-report><h1 class="report-heading">Отчёт по обращениям</h1><p class="muted" data-report-loading>Загружаем данные…</p></section>';
      return;
    }
    const preset = presetOf();
    const report = buildAppealsReport(appealsOf(items), preset.period, preset.now);
    const reminders = buildReminders(report.rows.map((row) => row.appeal), preset.now);
    root.innerHTML = renderReportPage(report, preset.period, presetId, reminders) + renderLocalDataPanel(localMessage, savedAt, SOURCE_TITLES[source]);
  };

  const downloadCsv = (): void => {
    if (items === null) return;
    const preset = presetOf();
    const report = buildAppealsReport(appealsOf(items), preset.period, preset.now);
    const blob = new Blob([reportToCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "appeals-report-" + preset.id + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  root.addEventListener("click", (event) => {
    const target = (event.target as Element | null)?.closest<HTMLElement>("[data-report-period],[data-report-csv],[data-local-action]");
    if (target === null || target === undefined) return;
    const period = target.dataset.reportPeriod;
    if (period !== undefined) {
      presetId = period;
      paint();
      return;
    }
    const action = target.dataset.localAction;
    if (action === undefined) {
      downloadCsv();
      return;
    }
    void (async () => {
      if (action === "save" && items !== null) {
        savedAt = new Date().toISOString();
        localMessage = await saveCurrentState(backend, items, savedAt, workspaceText());
      } else if (action === "export") {
        localMessage = await exportState(backend);
      } else if (action === "reset") {
        savedAt = "";
        localMessage = await resetState(backend);
        await load(false);
        paint();
        return;
      }
      paint();
    })();
  });

  root.addEventListener("change", (event) => {
    const input = (event.target as Element | null)?.closest<HTMLInputElement>("[data-local-action='import']");
    const file = input?.files?.[0];
    if (file === undefined) return;
    void (async () => {
      const imported = await importState(backend, await file.text());
      localMessage = imported.message + restoreWorkspace(imported.workspace);
      paint();
    })();
  });

  const load = async (repaint = true): Promise<void> => {
    const result = await resolveInboxSource(backend);
    source = result.source;
    if (result.source === "failed") {
      items = null;
      failure = result.reason;
    } else {
      failure = "";
      items = result.appeals;
    }
    if (repaint) paint();
  };

  paint();
  void load();
};
