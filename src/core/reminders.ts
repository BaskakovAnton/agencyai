/**
 * Напоминания и эскалация по срокам: у истекающего срока — напоминание исполнителю,
 * у просроченного — эскалация руководителю. Ключ повтора дневной: одна рассылка в день на обращение.
 */
import { deadlineStateOf, type ReportAppeal } from "./appeals-report.ts";

export type ReminderKind = "reminder" | "escalation";

/** Идентификатор руководителя: совпадает с src/core/access.ts. */
export const SUPERVISOR_ID = "supervisor";

export interface Reminder {
  readonly appealNumber: string;
  readonly kind: ReminderKind;
  readonly recipientId: string;
  readonly dueAt: string;
  readonly hoursLeft: number;
  readonly text: string;
  readonly dedupeKey: string;
}

const dayOf = (iso: string): string => iso.slice(0, 10);

export const reminderKey = (kind: ReminderKind, appealNumber: string, at: string): string =>
  kind + ":" + appealNumber + ":" + dayOf(at);

const hoursText = (hours: number): string => Math.max(1, Math.round(Math.abs(hours))) + " ч";
const daysText = (hours: number): string => Math.max(1, Math.round(Math.abs(hours) / 24)) + " дн.";

export const buildReminders = (
  appeals: readonly ReportAppeal[],
  now: string,
  sent: ReadonlySet<string> = new Set(),
): readonly Reminder[] => {
  const escalations: Reminder[] = [];
  const reminders: Reminder[] = [];

  for (const appeal of appeals) {
    const state = deadlineStateOf(appeal, now);
    if (state.state !== "overdue" && state.state !== "due_soon") continue;
    const kind: ReminderKind = state.state === "overdue" ? "escalation" : "reminder";
    const dedupeKey = reminderKey(kind, appeal.publicNumber, now);
    if (sent.has(dedupeKey)) continue;
    const recipientId = kind === "escalation" || appeal.assignee === "" ? SUPERVISOR_ID : appeal.assignee;
    const who = appeal.assignee === "" ? "нет исполнителя" : "исполнитель " + appeal.assignee;
    const text =
      kind === "escalation"
        ? "Просрочено на " + daysText(state.hoursLeft) + ": " + appeal.publicNumber + " — " + appeal.subject +
          " (" + who + ", срок " + dayOf(appeal.dueAt) + ")"
        : "Срок через " + hoursText(state.hoursLeft) + ": " + appeal.publicNumber + " — " + appeal.subject + " (" + who + ")";
    const item: Reminder = {
      appealNumber: appeal.publicNumber,
      kind,
      recipientId,
      dueAt: appeal.dueAt,
      hoursLeft: state.hoursLeft,
      text,
      dedupeKey,
    };
    if (kind === "escalation") escalations.push(item);
    else reminders.push(item);
  }

  escalations.sort((left, right) => left.hoursLeft - right.hoursLeft);
  reminders.sort((left, right) => left.hoursLeft - right.hoursLeft);
  return [...escalations, ...reminders];
};
