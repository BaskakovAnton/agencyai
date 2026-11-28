/**
 * Ленивая загрузка данных экрана из JSON. Данные лежат рядом со страницей (inbox.json),
 * поэтому они не попадают в бандл, а первый экран остаётся лёгким.
 * Сбой загрузки не молчит: экран показывает понятную причину.
 */
import { INBOX_DATA_FILE, parseInboxData, type InboxDataAppeal } from "../core/inbox-shape.ts";

export type InboxDataResult =
  | { readonly ok: true; readonly appeals: readonly InboxDataAppeal[] }
  | { readonly ok: false; readonly reason: string };

let cache: readonly InboxDataAppeal[] | null = null;

/** Сброс кэша: нужен тестам, чтобы проверять разные ответы подряд. */
export const resetInboxDataCache = (): void => {
  cache = null;
};

export const loadInboxAppeals = async (fetchFn: typeof fetch = fetch): Promise<InboxDataResult> => {
  if (cache !== null) return { ok: true, appeals: cache };
  try {
    const response = await fetchFn(INBOX_DATA_FILE, { cache: "no-cache" });
    if (!response.ok) return { ok: false, reason: "Файл данных " + INBOX_DATA_FILE + " недоступен (код " + response.status + ")." };
    const appeals = parseInboxData(await response.text());
    if (appeals === null) return { ok: false, reason: "Файл данных " + INBOX_DATA_FILE + " повреждён или имеет неверную форму." };
    cache = appeals;
    return { ok: true, appeals };
  } catch {
    return { ok: false, reason: "Не удалось загрузить " + INBOX_DATA_FILE + ": проверьте, что страница открыта по сети, а не как локальный файл." };
  }
};
