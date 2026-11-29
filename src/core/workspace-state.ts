/**
 * Состояние рабочего пространства для локального хранения (пилот A3).
 * Снимок обезличен: ФИО жителей не сохраняются (R-S6), версия схемы проверяется при разборе (R-S3).
 */
import type { ReportAppeal } from "./appeals-report.ts";

export const SCHEMA_VERSION = 2;
export const STORAGE_DB_NAME = "deputat360";
export const STORAGE_STORE = "workspace";

export interface WorkspaceSnapshot {
  readonly version: number;
  readonly savedAt: string;
  readonly appeals: readonly ReportAppeal[];
  /** Рабочее пространство орг-модели как текст JSON; пустая строка — не сохранялось. */
  readonly workspace: string;
}

export const anonymizeAppeals = (appeals: readonly ReportAppeal[]): readonly ReportAppeal[] =>
  appeals.map((appeal) => ({ ...appeal, citizenName: "" }));

export const createSnapshot = (
  appeals: readonly ReportAppeal[],
  savedAt: string,
  workspace = "",
): WorkspaceSnapshot => ({
  version: SCHEMA_VERSION,
  savedAt,
  appeals: anonymizeAppeals(appeals),
  workspace,
});

export const serializeSnapshot = (snapshot: WorkspaceSnapshot): string => JSON.stringify(snapshot, null, 2);

export type ParseCode = "bad-json" | "bad-shape" | "version";

export type ParseResult =
  | { readonly ok: true; readonly snapshot: WorkspaceSnapshot }
  | { readonly ok: false; readonly code: ParseCode; readonly reason: string };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

const isAppeal = (value: unknown): boolean => {
  const item = asRecord(value);
  if (item === null) return false;
  return (
    typeof item.publicNumber === "string" &&
    typeof item.channel === "string" &&
    typeof item.stream === "string" &&
    typeof item.status === "string" &&
    typeof item.createdAt === "string" &&
    typeof item.dueAt === "string" &&
    typeof item.subject === "string" &&
    typeof item.assignee === "string"
  );
};

export const parseSnapshot = (text: string): ParseResult => {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, code: "bad-json", reason: "Это не JSON-файл." };
  }
  const record = asRecord(value);
  if (record === null) return { ok: false, code: "bad-shape", reason: "Файл не похож на сохранённое состояние приёмной." };
  // Версию проверяем до формы: у старых файлов нет рабочего пространства, и причина должна быть про версию.
  if (record.version !== SCHEMA_VERSION) {
    return {
      ok: false,
      code: "version",
      reason: "Несовпадение версии схемы: ожидается " + SCHEMA_VERSION + ", в файле " + String(record.version) + ".",
    };
  }
  if (
    typeof record.savedAt !== "string" ||
    !Array.isArray(record.appeals) ||
    !record.appeals.every(isAppeal) ||
    typeof record.workspace !== "string"
  ) {
    return { ok: false, code: "bad-shape", reason: "Файл не похож на сохранённое состояние приёмной." };
  }
  return {
    ok: true,
    snapshot: {
      version: SCHEMA_VERSION,
      savedAt: record.savedAt,
      appeals: record.appeals as ReportAppeal[],
      workspace: record.workspace,
    },
  };
};
