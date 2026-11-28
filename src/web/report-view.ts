import { buildAppealsReport, reportToCsv } from "../core/appeals-report.ts";
import { buildReminders } from "../core/reminders.ts";
import { toReportAppeals } from "../data/inbox-demo.ts";
import { REPORT_PRESETS, renderReportPage } from "./report-html.ts";

/** Экран «Отчёт»: сводка за период и выгрузка CSV на демонстрационном наборе. */
export const mountReport = (root: HTMLElement): void => {
  let presetId = "2026-01";

  const presetOf = () => REPORT_PRESETS.find((preset) => preset.id === presetId) ?? (REPORT_PRESETS[0] as (typeof REPORT_PRESETS)[number]);

  const paint = (): void => {
    const preset = presetOf();
    const report = buildAppealsReport(toReportAppeals(), preset.period, preset.now);
    const reminders = buildReminders(report.rows.map((row) => row.appeal), preset.now);
    root.innerHTML = renderReportPage(report, preset.period, presetId, reminders);
  };

  const downloadCsv = (): void => {
    const preset = presetOf();
    const report = buildAppealsReport(toReportAppeals(), preset.period, preset.now);
    const blob = new Blob([reportToCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "appeals-report-" + preset.id + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  root.addEventListener("click", (event) => {
    const target = (event.target as Element | null)?.closest<HTMLElement>("[data-report-period],[data-report-csv]");
    if (target === null || target === undefined) return;
    const period = target.dataset.reportPeriod;
    if (period !== undefined) {
      presetId = period;
      paint();
      return;
    }
    downloadCsv();
  });

  paint();
};
