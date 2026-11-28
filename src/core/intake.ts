/**
 * Приём обращений: каналы, дедупликация и статусы. Чистые правила поверх хранилища в памяти —
 * прототип контрактов из docs/specifications/omnichannel-appeals-legal-technical.md.
 */
export type ChannelId = "form" | "vk" | "ok" | "max" | "telegram" | "whatsapp";
export type AppealStream = "official" | "operational";
export type AppealStatus = "new" | "in_progress" | "waiting_citizen" | "answered" | "closed" | "spam";

export interface IntakeMessage {
  readonly channel: ChannelId;
  readonly externalMessageId: string;
  readonly authorExternalId: string;
  readonly text: string;
  readonly receivedAt: string;
  readonly stream?: AppealStream;
  readonly citizenName?: string;
  readonly contact?: string;
  readonly identifiedBy?: string;
}

export interface AppealRecord {
  readonly id: string;
  readonly publicNumber: string;
  readonly stream: AppealStream;
  readonly channel: ChannelId;
  readonly status: AppealStatus;
  readonly citizenName: string;
  readonly contact: string;
  readonly subject: string;
  readonly createdAt: string;
  readonly dueAt: string;
  readonly identifiedBy: string;
  readonly assignee: string;
  readonly messages: readonly IntakeMessage[];
}

export interface IntakeFilter {
  readonly channel?: ChannelId;
  readonly stream?: AppealStream;
  readonly status?: AppealStatus;
}

export interface IntakeStore {
  readonly appeals: AppealRecord[];
  readonly seen: Map<string, string>;
  counter: number;
}

export type ReceiveResult =
  | { readonly ok: true; readonly appeal: AppealRecord; readonly duplicate: boolean }
  | { readonly ok: false; readonly reason: string };

export const CHANNEL_TITLES: Readonly<Record<ChannelId, string>> = {
  form: "Веб-форма",
  vk: "ВКонтакте",
  ok: "Одноклассники",
  max: "MAX",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

/** Подписи и тона статусов: цвет — второй канал, текст — первый. */
export const STATUS_TITLES: Readonly<Record<AppealStatus, string>> = {
  new: "Новое",
  in_progress: "В работе",
  waiting_citizen: "Ждём гражданина",
  answered: "Отвечено",
  closed: "Закрыто",
  spam: "Спам",
};

export const STATUS_TONES: Readonly<Record<AppealStatus, "blue" | "amber" | "green" | "gray" | "red">> = {
  new: "blue",
  in_progress: "amber",
  waiting_citizen: "gray",
  answered: "green",
  closed: "gray",
  spam: "red",
};

/** Ключ идемпотентности: канал + внешний идентификатор сообщения. */
export const dedupeKey = (channel: ChannelId, externalMessageId: string): string => channel + ":" + externalMessageId;

/** Срок официального обращения — 30 дней; оперативное юридических сроков не имеет. */
const OFFICIAL_DAYS = 30;

const addDays = (iso: string, days: number): string => {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return iso;
  return new Date(at + days * 24 * 3_600_000).toISOString();
};

export const createIntakeStore = (): IntakeStore => ({ appeals: [], seen: new Map(), counter: 0 });

const findByIdentity = (store: IntakeStore, message: IntakeMessage): AppealRecord | undefined =>
  store.appeals.find(
    (appeal) =>
      appeal.channel === message.channel &&
      appeal.status !== "closed" &&
      appeal.messages.some((item) => item.authorExternalId === message.authorExternalId),
  );

export const receiveMessage = (store: IntakeStore, message: IntakeMessage): ReceiveResult => {
  if (message.text.trim() === "") return { ok: false, reason: "Текст сообщения пуст." };
  const key = dedupeKey(message.channel, message.externalMessageId);
  const known = store.seen.get(key);
  if (known !== undefined) {
    const existing = store.appeals.find((appeal) => appeal.id === known);
    if (existing !== undefined) return { ok: true, appeal: existing, duplicate: true };
  }
  const stream: AppealStream = message.stream ?? "operational";
  if (stream === "official" && (message.identifiedBy ?? "") === "") {
    return { ok: false, reason: "Официальное обращение требует идентификации отправителя." };
  }
  const existing = findByIdentity(store, message);
  if (existing !== undefined) {
    const updated: AppealRecord = { ...existing, messages: [...existing.messages, message] };
    store.appeals[store.appeals.indexOf(existing)] = updated;
    store.seen.set(key, updated.id);
    return { ok: true, appeal: updated, duplicate: false };
  }
  store.counter += 1;
  const createdAt = message.receivedAt;
  const record: AppealRecord = {
    id: "appeal-" + store.counter,
    publicNumber: "ОБ-" + String(1000 + store.counter),
    stream,
    channel: message.channel,
    status: "new",
    citizenName: message.citizenName ?? "",
    contact: message.contact ?? "",
    subject: message.text.trim().slice(0, 80),
    createdAt,
    dueAt: stream === "official" ? addDays(createdAt, OFFICIAL_DAYS) : "",
    identifiedBy: message.identifiedBy ?? "",
    assignee: "",
    messages: [message],
  };
  store.appeals.push(record);
  store.seen.set(key, record.id);
  return { ok: true, appeal: record, duplicate: false };
};

export const listAppeals = (store: IntakeStore, filter: IntakeFilter = {}): readonly AppealRecord[] =>
  store.appeals.filter(
    (appeal) =>
      (filter.channel === undefined || appeal.channel === filter.channel) &&
      (filter.stream === undefined || appeal.stream === filter.stream) &&
      (filter.status === undefined || appeal.status === filter.status),
  );

export const setStatus = (
  store: IntakeStore,
  publicNumber: string,
  status: AppealStatus,
  assignee: string,
): { readonly ok: boolean; readonly appeal?: AppealRecord } => {
  const index = store.appeals.findIndex((appeal) => appeal.publicNumber === publicNumber);
  if (index < 0) return { ok: false };
  const current = store.appeals[index] as AppealRecord;
  const updated: AppealRecord = { ...current, status, assignee: assignee === "" ? current.assignee : assignee };
  store.appeals[index] = updated;
  return { ok: true, appeal: updated };
};
