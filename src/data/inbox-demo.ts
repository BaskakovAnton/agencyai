import type { ReportAppeal } from "../core/appeals-report.ts";
import type { AppealStatus, AppealStream, ChannelId } from "../core/intake.ts";

/**
 * Демонстрационный набор входящих: показывает, как выглядит единый inbox с канальными бейджами.
 * Записи вымышленные и служат только разметке; приём ведёт заглушка scripts/api-server.ts.
 */
export interface InboxAppeal {
  readonly publicNumber: string;
  readonly channel: ChannelId;
  readonly stream: AppealStream;
  readonly status: AppealStatus;
  readonly subject: string;
  readonly citizen: string;
  readonly receivedAt: string;
  readonly dueAt: string;
  readonly assignee: string;
}

export interface InboxFilter {
  readonly channel?: ChannelId;
  readonly stream?: AppealStream;
  readonly status?: AppealStatus;
}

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

export const inboxFiltered = (filter: InboxFilter): readonly InboxAppeal[] =>
  INBOX_APPEALS.filter(
    (item) =>
      (filter.channel === undefined || item.channel === filter.channel) &&
      (filter.stream === undefined || item.stream === filter.stream) &&
      (filter.status === undefined || item.status === filter.status),
  );

export interface InboxCounts {
  readonly total: number;
  readonly byChannel: Readonly<Record<ChannelId, number>>;
  readonly byStream: Readonly<Record<AppealStream, number>>;
  readonly byStatus: Readonly<Record<AppealStatus, number>>;
}

export const inboxCounts = (items: readonly InboxAppeal[]): InboxCounts => {
  const byChannel = { form: 0, vk: 0, ok: 0, max: 0, telegram: 0, whatsapp: 0 } as Record<ChannelId, number>;
  const byStream = { official: 0, operational: 0 } as Record<AppealStream, number>;
  const byStatus = { new: 0, in_progress: 0, waiting_citizen: 0, answered: 0, closed: 0, spam: 0 } as Record<AppealStatus, number>;
  for (const item of items) {
    byChannel[item.channel] += 1;
    byStream[item.stream] += 1;
    byStatus[item.status] += 1;
  }
  return { total: items.length, byChannel, byStream, byStatus };
};

/** Тот же демонстрационный набор в форме, нужной отчёту: без выдуманных полей. */
export const toReportAppeals = (items: readonly InboxAppeal[] = INBOX_APPEALS): readonly ReportAppeal[] =>
  items.map((item) => ({
    publicNumber: item.publicNumber,
    channel: item.channel,
    stream: item.stream,
    status: item.status,
    createdAt: item.receivedAt,
    dueAt: item.dueAt,
    citizenName: item.citizen,
    subject: item.subject,
    assignee: item.assignee,
  }));
