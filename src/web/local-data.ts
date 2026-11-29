/**
 * Локальные данные приёмной (пилот A3): сохранение состояния в браузере, выгрузка и загрузка JSON.
 * Сервера нет — это прямо написано в интерфейсе (R-U3).
 */
import { STATE_KEY, type StorageBackend } from "../core/storage-backend.ts";
import { STORAGE_DB_NAME, STORAGE_STORE, createSnapshot, parseSnapshot, serializeSnapshot } from "../core/workspace-state.ts";
import { toReportAppeals, type InboxDataAppeal } from "../core/inbox-shape.ts";
import type { AuditEntry } from "../core/audit.ts";
import { esc } from "./components.ts";

/** IndexedDB: база deputat360, версия 1, хранилище workspace (R-S1). */
const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(STORAGE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORAGE_STORE)) db.createObjectStore(STORAGE_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export const withStore = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const request = action(db.transaction(STORAGE_STORE, mode).objectStore(STORAGE_STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const createIndexedDbBackend = (): StorageBackend => ({
  read: async () => {
    const value = await withStore("readonly", (store) => store.get(STATE_KEY));
    return typeof value === "string" ? value : null;
  },
  write: async (value: string) => {
    await withStore("readwrite", (store) => store.put(value, STATE_KEY));
  },
  clear: async () => {
    await withStore("readwrite", (store) => store.delete(STATE_KEY));
  },
});

export const renderLocalDataPanel = (message: string, savedAt: string, source = ""): string =>
  '<section class="local-data" data-local-data>' +
  '<h2 class="report-title">Локальные данные</h2>' +
  '<p class="live-note" data-local-badge>Локальные данные: сохраняются в браузере, сервера нет. ФИО жителей не сохраняются.</p>' +
  '<div class="local-actions">' +
  '<button class="button" data-local-action="save">Сохранить состояние</button>' +
  '<button class="button" data-local-action="export">Выгрузить JSON</button>' +
  '<label class="button local-file">Загрузить файл<input type="file" accept="application/json,.json" data-local-action="import" /></label>' +
  '<button class="button" data-local-action="reset">Сбросить к демо</button></div>' +
  (source === "" ? "" : '<p class="muted" data-local-source>' + esc(source) + "</p>") +
  '<p class="muted" data-local-status>' + esc(message) + (savedAt === "" ? "" : " Сохранено: " + esc(savedAt.slice(0, 16).replace("T", " ")) + ".") + "</p>" +
  "</section>";

export const saveCurrentState = async (
  backend: StorageBackend,
  appeals: readonly InboxDataAppeal[],
  now: string,
  workspace = "",
): Promise<string> => {
  try {
    await backend.write(serializeSnapshot(createSnapshot(toReportAppeals(appeals), now, workspace)));
    return "Состояние сохранено в браузере.";
  } catch {
    return "Не удалось сохранить состояние.";
  }
};

export const exportState = async (backend: StorageBackend): Promise<string> => {
  const saved = await backend.read();
  if (saved === null) return "Сначала сохраните состояние — выгружать пока нечего.";
  const blob = new Blob([saved], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "deputat360-state.json";
  link.click();
  URL.revokeObjectURL(url);
  return "Файл состояния выгружен.";
};

export interface ImportResult {
  readonly message: string;
  /** Рабочее пространство из файла: пустая строка — в файле его не было. */
  readonly workspace: string;
}

export const importState = async (backend: StorageBackend, text: string): Promise<ImportResult> => {
  const parsed = parseSnapshot(text);
  if (!parsed.ok) return { message: "Файл не принят: " + parsed.reason, workspace: "" };
  await backend.write(serializeSnapshot(parsed.snapshot));
  return { message: "Состояние загружено из файла: обращений " + parsed.snapshot.appeals.length + ".", workspace: parsed.snapshot.workspace };
};

export const resetState = async (backend: StorageBackend): Promise<string> => {
  await backend.clear();
  return "Хранилище очищено, показывается демонстрационная модель.";
};

/** Ключ для журнала доступа в IndexedDB. */
export const AUDIT_KEY = "audit-log";

/** Сохранить журнал доступа (прежние записи + новая). */
export const saveAuditLog = async (entries: readonly AuditEntry[]): Promise<void> => {
  await withStore("readwrite", (store) => store.put(JSON.stringify(entries), AUDIT_KEY));
};

/** Загрузить журнал доступа. */
export const loadAuditLog = async (): Promise<readonly AuditEntry[]> => {
  const value = await withStore("readonly", (store) => store.get(AUDIT_KEY));
  if (value === undefined || value === null || typeof value !== "string") return [];
  try {
    return JSON.parse(value) as AuditEntry[];
  } catch {
    return [];
  }
};

/** Очистить журнал доступа. */
export const clearAuditLog = async (): Promise<void> => {
  await withStore("readwrite", (store) => store.delete(AUDIT_KEY));
};
