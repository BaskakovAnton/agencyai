/**
 * Исходящие ответы: очередь с повторами и «мертвыми» письмами.
 * В рабочей версии здесь брокер и воркеры; контракт и правила повторов те же.
 */
import type { ChannelId } from "./intake.ts";

/** Задержки перед повтором в минутах: после последней элемент считается неудачным. */
export const BACKOFF_MINUTES: readonly number[] = [1, 5, 15, 60];

/** Что несёт элемент очереди: ответ гражданину или служебное уведомление сотруднику. */
export type OutboxKind = "reply" | "reminder" | "escalation";

export interface OutboxPayload {
  readonly method: string;
  readonly body: string;
}

export interface OutboxItem {
  readonly id: string;
  readonly appealNumber: string;
  readonly channel: ChannelId;
  readonly kind: OutboxKind;
  readonly recipientId: string;
  readonly payload: OutboxPayload;
  status: "pending" | "sent" | "failed";
  attempts: number;
  nextAttemptAt: string;
  lastError: string;
}

export interface Outbox {
  readonly items: OutboxItem[];
  counter: number;
}

export const createOutbox = (): Outbox => ({ items: [], counter: 0 });

const addMinutes = (iso: string, minutes: number): string =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

export interface OutboxOptions {
  readonly kind: OutboxKind;
  readonly recipientId: string;
}

export const enqueue = (
  outbox: Outbox,
  appealNumber: string,
  channel: ChannelId,
  payload: OutboxPayload,
  now: string,
  options?: OutboxOptions,
): OutboxItem => {
  outbox.counter += 1;
  const item: OutboxItem = {
    id: "out-" + outbox.counter,
    appealNumber,
    channel,
    kind: options?.kind ?? "reply",
    recipientId: options?.recipientId ?? "",
    payload,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    lastError: "",
  };
  outbox.items.push(item);
  return item;
};

const find = (outbox: Outbox, id: string): OutboxItem | undefined => outbox.items.find((item) => item.id === id);

export const dueItems = (outbox: Outbox, now: string): readonly OutboxItem[] =>
  outbox.items.filter((item) => item.status === "pending" && item.nextAttemptAt <= now);

export const markSent = (outbox: Outbox, id: string, now: string): OutboxItem | undefined => {
  const item = find(outbox, id);
  if (item === undefined) return undefined;
  item.status = "sent";
  item.attempts += 1;
  item.nextAttemptAt = now;
  item.lastError = "";
  return item;
};

export const markFailed = (outbox: Outbox, id: string, error: string, now: string): OutboxItem | undefined => {
  const item = find(outbox, id);
  if (item === undefined) return undefined;
  item.attempts += 1;
  item.lastError = error;
  const delay = BACKOFF_MINUTES[item.attempts - 1];
  if (delay === undefined) item.status = "failed";
  else item.nextAttemptAt = addMinutes(now, delay);
  return item;
};

export interface OutboxStats {
  readonly total: number;
  readonly pending: number;
  readonly sent: number;
  readonly failed: number;
  readonly byChannel: Readonly<Record<ChannelId, number>>;
  readonly byKind: Readonly<Record<OutboxKind, number>>;
}

export const outboxStats = (outbox: Outbox): OutboxStats => {
  const byChannel = { form: 0, vk: 0, ok: 0, max: 0, telegram: 0, whatsapp: 0 } as Record<ChannelId, number>;
  const byKind = { reply: 0, reminder: 0, escalation: 0 } as Record<OutboxKind, number>;
  let pending = 0;
  let sent = 0;
  let failed = 0;
  for (const item of outbox.items) {
    byChannel[item.channel] += 1;
    byKind[item.kind] += 1;
    if (item.status === "pending") pending += 1;
    else if (item.status === "sent") sent += 1;
    else failed += 1;
  }
  return { total: outbox.items.length, pending, sent, failed, byChannel, byKind };
};
