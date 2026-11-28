/**
 * Напоминания и эскалации: очередь на отправку и состояние доставки.
 * Источник истины о факте рассылки — журнал доступа; доставку ведёт очередь исходящих.
 */
import type { Operator } from "../src/core/access.ts";
import type { AuditLog } from "../src/core/audit.ts";
import { visibleAppeals } from "../src/core/access.ts";
import { recordAudit } from "../src/core/audit.ts";
import type { IntakeStore } from "../src/core/intake.ts";
import { enqueue, type Outbox } from "../src/core/outbox.ts";
import { joinDelivery } from "../src/core/reminder-delivery.ts";
import { buildReminders } from "../src/core/reminders.ts";
import { json } from "./api-handlers.ts";

const nowIso = (): string => new Date().toISOString();

/**
 * Уже разосланные напоминания ищем в журнале: он и есть источник истины о рассылке.
 * День зашит в сам ключ (kind:номер:день), поэтому сравнивать отметки времени не нужно —
 * в журнале остаётся настоящий момент отправки, а не логический день расчёта.
 */
const sentKeysOf = (audit: AuditLog): ReadonlySet<string> =>
  new Set(audit.entries.filter((entry) => entry.action === "notify").map((entry) => entry.entityId));

export const remindersResponse = (store: IntakeStore, operator: Operator, url: URL, audit: AuditLog, outbox: Outbox): Response => {
  const now = url.searchParams.get("now") ?? nowIso();
  const sent = sentKeysOf(audit);
  // Показываем и уже разосланные: у них видно состояние доставки, а не только факт решения.
  const items = buildReminders(visibleAppeals(operator, store.appeals), now, new Set());
  const delivery = joinDelivery(items, outbox);
  const enriched = items.map((reminder, index) => ({
    ...reminder,
    dispatched: sent.has(reminder.dedupeKey),
    delivery: delivery[index]?.status ?? "unsent",
    attempts: delivery[index]?.attempts ?? 0,
    lastError: delivery[index]?.lastError ?? "",
  }));
  const pending = enriched.filter((item) => !item.dispatched).length;
  return json({ total: enriched.length, pending, items: enriched });
};

/** Прогон рассылки: напоминания уходят получателям, факт отправки пишется в журнал. */
export const dispatchReminders = (store: IntakeStore, operator: Operator, url: URL, audit: AuditLog, outbox: Outbox): Response => {
  const now = url.searchParams.get("now") ?? nowIso();
  const items = buildReminders(visibleAppeals(operator, store.appeals), now, sentKeysOf(audit));
  for (const reminder of items) {
    const appeal = store.appeals.find((item) => item.publicNumber === reminder.appealNumber);
    enqueue(
      outbox,
      reminder.appealNumber,
      appeal?.channel ?? "form",
      { method: "notify", body: JSON.stringify({ text: reminder.text, recipientId: reminder.recipientId }) },
      now,
      { kind: reminder.kind, recipientId: reminder.recipientId },
    );
    recordAudit(audit, {
      at: nowIso(),
      actorId: operator.id,
      actorRole: operator.role,
      action: "notify",
      entity: "appeal",
      entityId: reminder.dedupeKey,
      details: reminder.kind + " → " + reminder.recipientId,
    });
  }
  return json({ sent: items.length, items });
};
