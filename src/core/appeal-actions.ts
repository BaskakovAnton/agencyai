/**
 * Действия в карточке обращения (M1–M3): взять в работу, двинуть статус,
 * назначить исполнителя, подтвердить завершение. Доступность выводится из единой
 * модели прав (src/core/rights.ts), а не из отдельных проверок по месту.
 */
import { canSeeAppeal, operatorById, type Operator } from "./access.ts";
import type { AppealRecord, AppealStatus, IntakeStore } from "./intake.ts";
import { can } from "./rights.ts";

export type AppealAction = "take_to_work" | "move_forward" | "assign_to" | "approve_completion";

export const ACTION_TITLES: Readonly<Record<AppealAction, string>> = {
  take_to_work: "Взять в работу",
  move_forward: "Следующий статус",
  assign_to: "Назначить исполнителя",
  approve_completion: "Подтвердить завершение",
};

/** Подписи статусов для журнала: строчными, чтобы записи читались однородно. */
const AUDIT_STATUS: Readonly<Record<AppealStatus, string>> = {
  new: "новое",
  in_progress: "в работе",
  waiting_citizen: "ждём гражданина",
  answered: "отвечено",
  closed: "закрыто",
  spam: "спам",
};

const NEXT_STATUS: Readonly<Partial<Record<AppealStatus, AppealStatus>>> = {
  new: "in_progress",
  in_progress: "answered",
  answered: "closed",
};

export interface ActionAvailability {
  readonly action: AppealAction;
  readonly title: string;
  readonly allowed: boolean;
  readonly reason: string;
}

export interface ActionVerdict {
  readonly ok: boolean;
  readonly reason: string;
}

const ACTIONS: readonly AppealAction[] = ["take_to_work", "move_forward", "assign_to", "approve_completion"];

export const actionAllowed = (operator: Operator, appeal: AppealRecord, action: AppealAction): ActionVerdict => {
  if (!canSeeAppeal(operator, appeal)) {
    return { ok: false, reason: "Обращение не назначено на вас: " + appeal.publicNumber + "." };
  }
  if (appeal.status === "closed" || appeal.status === "spam") {
    return { ok: false, reason: "Обращение закрыто: " + appeal.publicNumber + "." };
  }
  if (action === "take_to_work") {
    if (!can(operator.role, "change_status")) return { ok: false, reason: "Роль «" + operator.name + "» не меняет статусы." };
    if (appeal.status !== "new") return { ok: false, reason: "Обращение уже в работе: " + appeal.publicNumber + "." };
    return { ok: true, reason: "" };
  }
  if (action === "move_forward") {
    if (!can(operator.role, "change_status")) return { ok: false, reason: "Роль «" + operator.name + "» не меняет статусы." };
    const next = NEXT_STATUS[appeal.status];
    if (next === undefined) return { ok: false, reason: "Дальше статуса нет: " + appeal.publicNumber + "." };
    if (next === "closed" && !can(operator.role, "close_appeal")) {
      return { ok: false, reason: "Роль «" + operator.name + "» не закрывает обращения: нет права закрывать." };
    }
    return { ok: true, reason: "" };
  }
  if (action === "assign_to") {
    if (!can(operator.role, "assign")) return { ok: false, reason: "Назначать обращения может только руководитель." };
    return { ok: true, reason: "" };
  }
  if (!can(operator.role, "close_appeal")) {
    return { ok: false, reason: "Роль «" + operator.name + "» не закрывает обращения: нет права подтверждать завершение." };
  }
  if (appeal.status !== "in_progress" && appeal.status !== "answered") {
    return { ok: false, reason: "Завершение подтверждают у обращения в работе или с ответом: " + appeal.publicNumber + "." };
  }
  return { ok: true, reason: "" };
};

export const availableActions = (operator: Operator, appeal: AppealRecord): readonly ActionAvailability[] =>
  ACTIONS.map((action) => {
    const verdict = actionAllowed(operator, appeal, action);
    return { action, title: ACTION_TITLES[action], allowed: verdict.ok, reason: verdict.reason };
  });

export type ApplyActionResult =
  | { readonly ok: true; readonly appeal: AppealRecord; readonly auditText: string }
  | { readonly ok: false; readonly code: "not_found" | "denied"; readonly reason: string };

/** Выполнение действия: проверка прав, переход состояния и текст для журнала. */
export const applyAppealAction = (
  store: IntakeStore,
  operator: Operator,
  number: string,
  action: AppealAction,
  payload: { readonly assignee?: string } = {},
): ApplyActionResult => {
  const index = store.appeals.findIndex((item) => item.publicNumber === number);
  if (index < 0) return { ok: false, code: "not_found", reason: "Обращение не найдено: " + number + "." };
  const appeal = store.appeals[index] as AppealRecord;
  const verdict = actionAllowed(operator, appeal, action);
  if (!verdict.ok) return { ok: false, code: "denied", reason: verdict.reason };

  if (action === "take_to_work" || action === "assign_to") {
    const wanted = (payload.assignee ?? "") === "" && action === "take_to_work" ? operator.id : String(payload.assignee ?? "");
    const target = operatorById(wanted);
    if (target === undefined) return { ok: false, code: "denied", reason: "Исполнитель не найден: " + wanted + "." };
    const next: AppealRecord = {
      ...appeal,
      assignee: target.id,
      status: appeal.status === "new" ? "in_progress" : appeal.status,
    };
    store.appeals[index] = next;
    const text = action === "take_to_work" ? "статус: " + AUDIT_STATUS.in_progress + ", исполнитель: " + target.name : "исполнитель: " + target.name;
    return { ok: true, appeal: next, auditText: text };
  }
  if (action === "move_forward") {
    const status = NEXT_STATUS[appeal.status] as AppealStatus;
    const next: AppealRecord = { ...appeal, status };
    store.appeals[index] = next;
    return { ok: true, appeal: next, auditText: "статус: " + AUDIT_STATUS[status] };
  }
  const next: AppealRecord = { ...appeal, status: "closed" };
  store.appeals[index] = next;
  return { ok: true, appeal: next, auditText: "завершение подтверждено, статус: " + AUDIT_STATUS.closed };
};
