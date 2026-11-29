import { expect, test } from "bun:test";
import { applyAppealAction, availableActions } from "../src/core/appeal-actions.ts";
import { OPERATORS, operatorById, type Operator } from "../src/core/access.ts";
import { createIntakeStore, receiveMessage, type IntakeStore } from "../src/core/intake.ts";

const at = "2026-01-10T12:00:00.000Z";
const assistant = operatorById("assistant-1") as Operator;
const other = operatorById("assistant-2") as Operator;
const supervisor = operatorById("supervisor") as Operator;

const withAppeal = (assignee: string, status: "new" | "in_progress" | "answered" = "new"): { store: IntakeStore; number: string } => {
  const store = createIntakeStore();
  const result = receiveMessage(store, {
    channel: "telegram",
    externalMessageId: "m1",
    authorExternalId: "u1",
    text: "Прошу помочь с освещением во дворе дома 12.",
    receivedAt: "2026-01-02T10:00:00.000Z",
  });
  const number = result.ok ? result.appeal.publicNumber : "";
  const appeal = store.appeals[0];
  if (appeal !== undefined && assignee !== "") {
    store.appeals[0] = { ...appeal, assignee, status };
  } else if (appeal !== undefined) {
    store.appeals[0] = { ...appeal, status };
  }
  return { store, number };
};

const titles = (operator: Operator, store: IntakeStore, number: string): string[] =>
  availableActions(operator, store.appeals[0]!).filter((item) => item.allowed).map((item) => item.action);

test("набор действий зависит от прав и состояния обращения", () => {
  const mine = withAppeal("assistant-1");
  expect(titles(assistant, mine.store, mine.number)).toContain("take_to_work");
  expect(titles(assistant, mine.store, mine.number)).not.toContain("assign_to");
  expect(titles(assistant, mine.store, mine.number)).not.toContain("approve_completion");
  expect(titles(supervisor, mine.store, mine.number)).toEqual(expect.arrayContaining(["take_to_work", "assign_to"]));
});

test("чужое обращение помощнику недоступно, причина названа", () => {
  const foreign = withAppeal("assistant-2");
  const actions = availableActions(assistant, foreign.store.appeals[0]!);
  expect(actions.every((item) => !item.allowed)).toBe(true);
  expect(actions[0]?.reason).toContain("не назначено");
  const result = applyAppealAction(foreign.store, assistant, foreign.number, "take_to_work", {}, at);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.reason).toContain("не назначено");
  expect(titles(other, foreign.store, foreign.number)).toContain("take_to_work");
});

test("взятие в работу назначает исполнителя и меняет статус", () => {
  const { store, number } = withAppeal("");
  const result = applyAppealAction(store, supervisor, number, "take_to_work", { assignee: "assistant-1" }, at);
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.appeal.status).toBe("in_progress");
    expect(result.appeal.assignee).toBe("assistant-1");
    expect(result.auditText).toContain("в работе");
  }
  expect(applyAppealAction(store, supervisor, "ОБ-9999", "take_to_work", {}, at).ok).toBe(false);
});

test("движение по статусам: отвечено, затем закрытие только с правом закрывать", () => {
  const { store, number } = withAppeal("assistant-1", "in_progress");
  const byAssistant = applyAppealAction(store, assistant, number, "move_forward", {}, at);
  expect(byAssistant.ok).toBe(true);
  if (byAssistant.ok) expect(byAssistant.appeal.status).toBe("answered");
  const close = applyAppealAction(store, assistant, number, "move_forward", {}, at);
  expect(close.ok).toBe(false);
  if (!close.ok) expect(close.reason).toContain("закры");
  const byDeputy = applyAppealAction(store, supervisor, number, "approve_completion", {}, at);
  expect(byDeputy.ok).toBe(true);
  if (byDeputy.ok) expect(byDeputy.appeal.status).toBe("closed");
  const again = availableActions(supervisor, store.appeals[0]!);
  expect(again.every((item) => !item.allowed)).toBe(true);
});

test("назначение исполнителя доступно только с правом назначать и только известному оператору", () => {
  const { store, number } = withAppeal("");
  const denied = applyAppealAction(store, assistant, number, "assign_to", { assignee: "assistant-2" }, at);
  expect(denied.ok).toBe(false);
  const unknown = applyAppealAction(store, supervisor, number, "assign_to", { assignee: "нет-такого" }, at);
  expect(unknown.ok).toBe(false);
  if (!unknown.ok) expect(unknown.reason).toContain("не найден");
  const ok = applyAppealAction(store, supervisor, number, "assign_to", { assignee: "assistant-2" }, at);
  expect(ok.ok).toBe(true);
  if (ok.ok) expect(ok.appeal.assignee).toBe("assistant-2");
  expect(OPERATORS.length).toBe(3);
});
