/**
 * Доставка напоминаний: состояние берётся из очереди исходящих, а не из отдельного реестра.
 * Напоминание сопоставляется с элементом очереди по обращению, виду и получателю.
 */
import type { Outbox, OutboxItem } from "./outbox.ts";
import type { Reminder } from "./reminders.ts";

/** Словарь состояний тот же, что у очереди: 'pending' — элемент ждёт отправки. */
export type DeliveryStatus = "unsent" | "pending" | "sent" | "failed";

export const DELIVERY_TITLES: Readonly<Record<DeliveryStatus, string>> = {
  unsent: "не отправлено",
  pending: "в очереди",
  sent: "отправлено",
  failed: "ошибка отправки",
};

export interface ReminderDelivery {
  readonly reminder: Reminder;
  readonly status: DeliveryStatus;
  readonly attempts: number;
  readonly lastError: string;
}

const matches = (item: OutboxItem, reminder: Reminder): boolean =>
  item.appealNumber === reminder.appealNumber &&
  item.kind === reminder.kind &&
  item.recipientId === reminder.recipientId;

export const joinDelivery = (reminders: readonly Reminder[], outbox: Outbox): readonly ReminderDelivery[] =>
  reminders.map((reminder) => {
    const related = outbox.items.filter((item) => matches(item, reminder));
    const last = related[related.length - 1];
    if (last === undefined) return { reminder, status: "unsent", attempts: 0, lastError: "" };
    return { reminder, status: last.status, attempts: last.attempts, lastError: last.lastError };
  });
