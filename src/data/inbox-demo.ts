import type { ReportAppeal } from "../core/appeals-report.ts";
import { filterInbox, toReportAppeals as toReport } from "../core/inbox-shape.ts";
import type { InboxDataAppeal, InboxDataFilter } from "../core/inbox-shape.ts";
import type { AppealStatus, AppealStream, ChannelId } from "../core/intake.ts";

/**
 * Демонстрационный набор входящих: показывает, как выглядит единый inbox с канальными бейджами.
 * Записи вымышленные и служат только разметке; приём ведёт заглушка scripts/api-server.ts.
 */
/** Тип набора: та же форма, что уезжает в JSON. */
export type InboxAppeal = InboxDataAppeal;

export type InboxFilter = InboxDataFilter;

const days = (iso: string, count: number): string => new Date(Date.parse(iso) + count * 24 * 3_600_000).toISOString();

export const INBOX_APPEALS: readonly InboxAppeal[] = [
  { publicNumber: "ОБ-1001", channel: "telegram", stream: "operational", status: "new", subject: "Не горит фонарь у дома 12", citizen: "Иван", receivedAt: "2026-01-02T10:15:00.000Z", dueAt: "", assignee: "" },
  { publicNumber: "ОБ-1002", channel: "form", stream: "official", status: "in_progress", subject: "Прошу разъяснить порядок благоустройства двора", citizen: "Пётр Петров", receivedAt: "2026-01-02T08:40:00.000Z", dueAt: days("2026-01-02T08:40:00.000Z", 30), assignee: "assistant-1" },
  { publicNumber: "ОБ-1003", channel: "vk", stream: "operational", status: "answered", subject: "Мусор у контейнерной площадки", citizen: "Анна", receivedAt: "2026-01-01T19:05:00.000Z", dueAt: "", assignee: "assistant-2" },
  { publicNumber: "ОБ-1004", channel: "max", stream: "operational", status: "in_progress", subject: "Затопило подвал, нужна помощь", citizen: "Сергей", receivedAt: "2026-01-01T12:30:00.000Z", dueAt: "", assignee: "assistant-1" },
  { publicNumber: "ОБ-1005", channel: "whatsapp", stream: "operational", status: "waiting_citizen", subject: "Уточните адрес по обращению о яме", citizen: "Ольга", receivedAt: "2025-12-31T16:20:00.000Z", dueAt: "", assignee: "assistant-2" },
  { publicNumber: "ОБ-1006", channel: "ok", stream: "operational", status: "new", subject: "Просьба проверить работу управляющей компании", citizen: "Николай", receivedAt: "2025-12-31T09:10:00.000Z", dueAt: "", assignee: "" },
  { publicNumber: "ОБ-1007", channel: "form", stream: "official", status: "answered", subject: "Запрос о сроках ремонта дороги на улице Садовой", citizen: "Мария Иванова", receivedAt: "2025-12-30T11:00:00.000Z", dueAt: days("2025-12-30T11:00:00.000Z", 30), assignee: "assistant-1" },
  { publicNumber: "ОБ-1008", channel: "telegram", stream: "operational", status: "closed", subject: "Спасибо, вопрос решили", citizen: "Иван", receivedAt: "2025-12-29T14:45:00.000Z", dueAt: "", assignee: "assistant-2" },
  { publicNumber: "ОБ-1009", channel: "vk", stream: "official", status: "in_progress", subject: "Обращение о качестве воды в доме 7", citizen: "Дмитрий", receivedAt: "2025-12-29T10:05:00.000Z", dueAt: days("2025-12-29T10:05:00.000Z", 30), assignee: "assistant-1" },
  { publicNumber: "ОБ-1010", channel: "max", stream: "operational", status: "spam", subject: "Реклама услуг", citizen: "—", receivedAt: "2025-12-28T20:00:00.000Z", dueAt: "", assignee: "" },
  { publicNumber: "ОБ-1011", channel: "form", stream: "operational", status: "new", subject: "Вопрос по расписанию приёма", citizen: "Елена", receivedAt: "2025-12-28T09:30:00.000Z", dueAt: "", assignee: "" },
  { publicNumber: "ОБ-1012", channel: "whatsapp", stream: "operational", status: "in_progress", subject: "Сломан светофор на перекрёстке", citizen: "Артём", receivedAt: "2025-12-27T18:15:00.000Z", dueAt: "", assignee: "assistant-2" },
  { publicNumber: "ОБ-1013", channel: "ok", stream: "operational", status: "answered", subject: "Просьба разобраться с парковкой во дворе", citizen: "Татьяна", receivedAt: "2025-12-26T13:40:00.000Z", dueAt: "", assignee: "assistant-1" },
  { publicNumber: "ОБ-1015", channel: "form", stream: "official", status: "in_progress", subject: "Прошу разъяснить порядок ремонта дороги на улице Садовой", citizen: "Мария Иванова", receivedAt: "2025-12-01T09:00:00.000Z", dueAt: "2025-12-31T09:00:00.000Z", assignee: "assistant-1" },
  { publicNumber: "ОБ-1014", channel: "telegram", stream: "operational", status: "waiting_citizen", subject: "Нужны документы по обращению о подтоплении", citizen: "Павел", receivedAt: "2025-12-25T08:20:00.000Z", dueAt: "", assignee: "assistant-2" },
];

export const inboxFiltered = (filter: InboxFilter): readonly InboxAppeal[] => filterInbox(INBOX_APPEALS, filter);

/** Счётчики живут в общем модуле: набор уезжает в JSON, а код остаётся. */
export { inboxCounts } from "../core/inbox-shape.ts";

/** Форма отчёта: по умолчанию весь демонстрационный набор. */
export const toReportAppeals = (items: readonly InboxAppeal[] = INBOX_APPEALS): readonly ReportAppeal[] => toReport(items);
export type { InboxCounts } from "../core/inbox-shape.ts";
