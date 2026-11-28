/**
 * Источник данных экрана: сохранённое в браузере состояние важнее демонстрационного файла (R-S3).
 * Если снимок битый — не молчим и не падаем, а берём файл; если и файл недоступен — показываем причину.
 */
import { toInboxDataAppeals, type InboxDataAppeal } from "../core/inbox-shape.ts";
import type { StorageBackend } from "../core/storage-backend.ts";
import { parseSnapshot } from "../core/workspace-state.ts";
import { loadInboxAppeals, type InboxDataResult } from "./remote-data.ts";

export type InboxSource = "saved" | "demo" | "failed";

export interface InboxSourceResult {
  readonly source: InboxSource;
  readonly appeals: readonly InboxDataAppeal[];
  readonly reason: string;
}

export const SOURCE_TITLES: Readonly<Record<InboxSource, string>> = {
  saved: "Показано: сохранённое состояние из браузера.",
  demo: "Показано: демонстрационный набор из файла inbox.json.",
  failed: "Данные не загружены.",
};

export const resolveInboxSource = async (
  backend: StorageBackend,
  loader: () => Promise<InboxDataResult> = loadInboxAppeals,
): Promise<InboxSourceResult> => {
  const saved = await backend.read();
  if (saved !== null) {
    const parsed = parseSnapshot(saved);
    if (parsed.ok) return { source: "saved", appeals: toInboxDataAppeals(parsed.snapshot.appeals), reason: "" };
  }
  const loaded = await loader();
  if (loaded.ok) return { source: "demo", appeals: loaded.appeals, reason: "" };
  return { source: "failed", appeals: [], reason: loaded.reason };
};
