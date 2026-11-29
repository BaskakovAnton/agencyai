/**
 * Единая модель прав приёмной: одна роль — один набор действий.
 * Роли берутся из словаря модели (src/data/roles.ts), учётные записи операторов ссылаются на них,
 * и ни в интерфейсе, ни в API нет второго словаря ролей.
 */
import type { RoleId } from "../types.ts";

export type IntakeAction =
  | "work_in_intake"
  | "view_all"
  | "view_assigned"
  | "change_status"
  | "close_appeal"
  | "assign"
  | "reply"
  | "read_audit"
  | "dispatch_reminders"
  | "upload_attachment";

export const ACTION_TITLES: Readonly<Record<IntakeAction, string>> = {
  work_in_intake: "работа во входящих",
  view_all: "видеть все обращения",
  view_assigned: "видеть назначенные обращения",
  change_status: "менять статус",
  close_appeal: "закрывать обращения",
  assign: "назначать исполнителя",
  reply: "отвечать гражданину",
  read_audit: "читать журнал доступа",
  dispatch_reminders: "рассылать напоминания",
  upload_attachment: "загружать вложения",
};

/** Что может каждая роль. Пустой список — роль к приёмной отношения не имеет. */
export const ROLE_RIGHTS: Readonly<Record<RoleId, readonly IntakeAction[]>> = {
  resident: [],
  deputy: ["work_in_intake", "view_all", "change_status", "close_appeal", "assign", "reply", "read_audit", "dispatch_reminders", "upload_attachment"],
  assistant: ["work_in_intake", "view_assigned", "change_status", "reply", "upload_attachment"],
  contractor: ["work_in_intake", "view_assigned", "change_status", "upload_attachment"],
  system: [],
  observer: ["work_in_intake", "view_all", "read_audit"],
  auditor: ["work_in_intake", "view_all", "read_audit"],
};

export const rightsOf = (role: RoleId): readonly IntakeAction[] => ROLE_RIGHTS[role];

export const can = (role: RoleId, action: IntakeAction): boolean => rightsOf(role).includes(action);

/** Короткая подпись прав роли для интерфейса: без выдуманных возможностей. */
export const rightsSummary = (role: RoleId): string => {
  const rights = rightsOf(role).filter((action) => action !== "work_in_intake");
  if (rights.length === 0) return "нет доступа к входящим";
  return rights.map((action) => ACTION_TITLES[action]).join(", ");
};

/** Учётные записи демонстрации по ролям: у двух ролей есть операторы, остальные — для примерки прав. */
export const ROLE_ACCOUNTS: Readonly<Partial<Record<RoleId, readonly string[]>>> = {
  assistant: ["assistant-1", "assistant-2"],
  deputy: ["supervisor"],
};

export const accountsOf = (role: RoleId): readonly string[] => ROLE_ACCOUNTS[role] ?? [];
