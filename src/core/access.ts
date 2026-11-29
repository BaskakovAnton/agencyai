/**
 * Доступ операторов к обращениям: правила выведены из единой модели прав (src/core/rights.ts).
 * Помощник видит и меняет только свои обращения; депутат-диспетчер — все и только он назначает.
 * Учётная запись ссылается на роль модели — второго словаря ролей нет.
 */
import { can } from "./rights.ts";
import type { RoleId } from "../types.ts";

export interface Operator {
  readonly id: string;
  readonly name: string;
  readonly role: RoleId;
}

export const OPERATORS: readonly Operator[] = [
  { id: "assistant-1", name: "Помощник 1", role: "assistant" },
  { id: "assistant-2", name: "Помощник 2", role: "assistant" },
  { id: "supervisor", name: "Руководитель", role: "deputy" },
];

export const operatorById = (id: string): Operator | undefined => OPERATORS.find((operator) => operator.id === id);

/** Минимум, который нужен правилам доступа: обращение с исполнителем. */
export interface AssignableAppeal {
  readonly assignee: string;
  readonly publicNumber?: string;
}

export interface Right {
  readonly ok: boolean;
  readonly reason?: string;
}

const granted: Right = { ok: true };
const labelOf = (appeal: AssignableAppeal): string =>
  appeal.publicNumber === undefined ? "" : ": " + appeal.publicNumber;

export const canSeeAppeal = (operator: Operator, appeal: AssignableAppeal): boolean =>
  can(operator.role, "view_all") || (can(operator.role, "view_assigned") && appeal.assignee === operator.id);

export const visibleAppeals = <T extends AssignableAppeal>(operator: Operator, appeals: readonly T[]): readonly T[] =>
  appeals.filter((appeal) => canSeeAppeal(operator, appeal));

export const canChangeStatus = (operator: Operator, appeal: AssignableAppeal): Right => {
  if (!canSeeAppeal(operator, appeal)) return { ok: false, reason: "Обращение не назначено на вас" + labelOf(appeal) + "." };
  if (!can(operator.role, "change_status")) return { ok: false, reason: "Роль «" + operator.name + "» не меняет статусы обращений." };
  return granted;
};

export const canAssign = (operator: Operator, appeal: AssignableAppeal): Right =>
  can(operator.role, "assign")
    ? granted
    : { ok: false, reason: "Назначать обращения может только руководитель" + labelOf(appeal) + "." };

export const canSeeAudit = (operator: Operator): Right =>
  can(operator.role, "read_audit") ? granted : { ok: false, reason: "Журнал доступа доступен только руководителю." };

/** Роль видит все обращения — от этого зависит подпись видимости в интерфейсе. */
export const seesAllAppeals = (operator: Operator): boolean => can(operator.role, "view_all");
