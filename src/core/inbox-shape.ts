/**
 * Форма демонстрационного набора входящих и её преобразования.
 * Данные уезжают в JSON (inbox.json), а эти функции остаются в бандле — они маленькие.
 */
import type { ReportAppeal } from "./appeals-report.ts";
import { createIntakeStore, type AppealRecord, type AppealStatus, type AppealStream, type ChannelId, type IntakeStore } from "./intake.ts";

export interface InboxDataAppeal {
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

export interface InboxDataFilter {
  readonly channel?: ChannelId;
  readonly stream?: AppealStream;
  readonly status?: AppealStatus;
}

export const filterInbox = <T extends InboxDataAppeal>(items: readonly T[], filter: InboxDataFilter): readonly T[] =>
  items.filter(
    (item) =>
      (filter.channel === undefined || item.channel === filter.channel) &&
      (filter.stream === undefined || item.stream === filter.stream) &&
      (filter.status === undefined || item.status === filter.status),
  );

export const toReportAppeals = (items: readonly InboxDataAppeal[]): readonly ReportAppeal[] =>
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

/** Обратное преобразование: из формы отчёта в форму набора (например, из сохранённого снимка). */
export const toInboxDataAppeals = (items: readonly ReportAppeal[]): readonly InboxDataAppeal[] =>
  items.map((item) => ({
    publicNumber: item.publicNumber,
    channel: item.channel,
    stream: item.stream,
    status: item.status,
    subject: item.subject,
    citizen: item.citizenName,
    receivedAt: item.createdAt,
    dueAt: item.dueAt,
    assignee: item.assignee,
  }));

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export const isInboxDataAppeal = (value: unknown): value is InboxDataAppeal => {
  const item = asRecord(value);
  if (item === null) return false;
  return (
    typeof item.publicNumber === "string" &&
    typeof item.channel === "string" &&
    typeof item.stream === "string" &&
    typeof item.status === "string" &&
    typeof item.subject === "string" &&
    typeof item.citizen === "string" &&
    typeof item.receivedAt === "string" &&
    typeof item.dueAt === "string" &&
    typeof item.assignee === "string"
  );
};

/** Разбор файла данных: строгая проверка формы, чтобы битый JSON не ломал экран молча. */
export const parseInboxData = (text: string): readonly InboxDataAppeal[] | null => {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!Array.isArray(value) || !value.every(isInboxDataAppeal)) return null;
  return value as readonly InboxDataAppeal[];
};

export const serializeInboxData = (items: readonly InboxDataAppeal[]): string => JSON.stringify(items, null, 2) + "\n";

export interface InboxCounts {
  readonly total: number;
  readonly byChannel: Readonly<Record<ChannelId, number>>;
  readonly byStream: Readonly<Record<AppealStream, number>>;
  readonly byStatus: Readonly<Record<AppealStatus, number>>;
}

/** Сводка по набору: без выдуманных нулей, только по переданным записям. */
export const inboxCounts = (items: readonly InboxDataAppeal[]): InboxCounts => {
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

export const INBOX_DATA_FILE = "inbox.json";

/** Демонстрационный набор в форме хранилища приёма: действия карточки идут через то же ядро. */
export const toIntakeStore = (items: readonly InboxDataAppeal[]): IntakeStore => {
  const store = createIntakeStore();
  store.appeals.push(
    ...items.map(
      (item, index): AppealRecord => ({
        id: "demo-" + (index + 1),
        publicNumber: item.publicNumber,
        stream: item.stream,
        channel: item.channel,
        status: item.status,
        citizenName: item.citizen,
        contact: "",
        subject: item.subject,
        createdAt: item.receivedAt,
        dueAt: item.dueAt,
        identifiedBy: "",
        assignee: item.assignee,
        messages: [],
      }),
    ),
  );
  return store;
};
