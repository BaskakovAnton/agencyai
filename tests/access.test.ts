import { expect, test } from "bun:test";
import { canAssign, canChangeStatus, canSeeAppeal, canSeeAudit, OPERATORS, operatorById, visibleAppeals, type Operator } from "../src/core/access.ts";
import type { AppealRecord } from "../src/core/intake.ts";

const appeal = (over: Partial<AppealRecord> = {}): AppealRecord => ({
  id: "appeal-1",
  publicNumber: "ОБ-1001",
  stream: "operational",
  channel: "telegram",
  status: "new",
  citizenName: "Иван",
  contact: "ivanov@example.ru",
  subject: "Фонарь",
  createdAt: "2026-01-02T10:00:00.000Z",
  dueAt: "",
  identifiedBy: "",
  assignee: "",
  messages: [],
  ...over,
});

const assistant = operatorById("assistant-1") as Operator;
const other = operatorById("assistant-2") as Operator;
const supervisor = operatorById("supervisor") as Operator;

test("операторы: два помощника и supervisor, поиск по идентификатору", () => {
  expect(OPERATORS.length).toBe(3);
  expect(assistant.role).toBe("assistant");
  expect(supervisor.role).toBe("deputy"); // учётная запись ссылается на роль модели
  expect(operatorById("нет-такого")).toBeUndefined();
});

test("видимость: помощник видит только свои, supervisor — все", () => {
  const mine = appeal({ assignee: "assistant-1" });
  const foreign = appeal({ assignee: "assistant-2" });
  const free = appeal({ assignee: "" });
  expect(canSeeAppeal(assistant, mine)).toBe(true);
  expect(canSeeAppeal(assistant, foreign)).toBe(false);
  expect(canSeeAppeal(assistant, free)).toBe(false);
  expect(canSeeAppeal(supervisor, foreign)).toBe(true);
  expect(canSeeAppeal(supervisor, free)).toBe(true);
  const list = visibleAppeals(assistant, [mine, foreign, free]);
  expect(list.map((item) => item.publicNumber)).toEqual(["ОБ-1001"]);
  expect(visibleAppeals(supervisor, [mine, foreign, free]).length).toBe(3);
});

test("права: помощник меняет только свои, назначать может только supervisor", () => {
  const mine = appeal({ assignee: "assistant-1" });
  const foreign = appeal({ assignee: "assistant-2" });
  expect(canChangeStatus(assistant, mine).ok).toBe(true);
  expect(canChangeStatus(assistant, foreign).ok).toBe(false);
  expect(canChangeStatus(assistant, foreign).reason).toContain("не назначено");
  expect(canChangeStatus(supervisor, foreign).ok).toBe(true);
  expect(canAssign(assistant, mine).ok).toBe(false);
  expect(canAssign(supervisor, mine).ok).toBe(true);
});

test("журнал доступа видит только supervisor", () => {
  expect(canSeeAudit(supervisor).ok).toBe(true);
  expect(canSeeAudit(assistant).ok).toBe(false);
  expect(canSeeAudit(assistant).reason).toContain("руководител");
  expect(other.role).toBe("assistant");
});
