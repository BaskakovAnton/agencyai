/**
 * Доступ операторов к обращениям: помощник видит и меняет только свои обращения,
 * supervisor — все и только он назначает и читает журнал доступа.
 */
/** Минимум, который нужен правилам доступа: обращение с исполнителем. */
export interface AssignableAppeal {
  readonly assignee: string;
  readonly publicNumber?: string;
}

export type OperatorRole = "assistant" | "supervisor";

export interface Operator {
  readonly id: string;
  readonly name: string;
  readonly role: OperatorRole;
}

export const OPERATORS: readonly Operator[] = [
  { id: "assistant-1", name: "Помощник 1", role: "assistant" },
  { id: "assistant-2", name: "Помощник 2", role: "assistant" },
  { id: "supervisor", name: "Руководитель", role: "supervisor" },
];

export const operatorById = (id: string): Operator | undefined => OPERATORS.find((operator) => operator.id === id);

export interface Right {
  readonly ok: boolean;
  readonly reason?: string;
}

const granted: Right = { ok: true };

export const canSeeAppeal = (operator: Operator, appeal: AssignableAppeal): boolean =>
  operator.role === "supervisor" || appeal.assignee === operator.id;

export const visibleAppeals = <T extends AssignableAppeal>(operator: Operator, appeals: readonly T[]): readonly T[] =>
  appeals.filter((appeal) => canSeeAppeal(operator, appeal));

const labelOf = (appeal: AssignableAppeal): string =>
  appeal.publicNumber === undefined ? "" : ": " + appeal.publicNumber;

export const canChangeStatus = (operator: Operator, appeal: AssignableAppeal): Right =>
  canSeeAppeal(operator, appeal) ? granted : { ok: false, reason: "Обращение не назначено на вас" + labelOf(appeal) + "." };

export const canAssign = (operator: Operator, appeal: AssignableAppeal): Right =>
  operator.role === "supervisor"
    ? granted
    : { ok: false, reason: "Назначать обращения может только supervisor: " + appeal.publicNumber + "." };

export const canSeeAudit = (operator: Operator): Right =>
  operator.role === "supervisor" ? granted : { ok: false, reason: "Журнал доступа доступен только руководителю." };
