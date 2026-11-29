import { expect, test } from "bun:test";
import { INBOX_APPEALS, toReportAppeals } from "../src/data/inbox-demo.ts";
import { toIntakeStore } from "../src/core/inbox-shape.ts";
import { operatorById, type Operator } from "../src/core/access.ts";
import { renderInboxList } from "../src/web/inbox-html.ts";

const store = toIntakeStore(INBOX_APPEALS);
const assistant = operatorById("assistant-1") as Operator;
const supervisor = operatorById("supervisor") as Operator;

test("панель действий: руководитель видит назначение, помощник — нет", () => {
  const asDeputy = renderInboxList(INBOX_APPEALS, supervisor, store);
  expect(asDeputy).toContain("data-appeal-actions");
  expect(asDeputy).toContain('data-appeal-action="take_to_work"');
  expect(asDeputy).toContain('data-appeal-action="assign_to"');
  const asAssistant = renderInboxList(INBOX_APPEALS, assistant, store);
  expect(asAssistant).not.toContain('data-appeal-action="assign_to"');
});

test("панель без прав объясняет причину словами, а не пустотой", () => {
  const foreign = INBOX_APPEALS.filter((item) => item.assignee === "assistant-2");
  const html = renderInboxList(foreign, assistant, store);
  expect(html).toContain("data-appeal-actions");
  expect(html).toContain("не назначено на вас");
  expect(html).not.toContain("data-appeal-action=");
});

test("без оператора панель не рисуется: разметка списка остаётся прежней", () => {
  const plain = renderInboxList(INBOX_APPEALS);
  expect(plain).not.toContain("data-appeal-actions");
  expect((plain.match(/data-inbox-row=/g) ?? []).length).toBe(INBOX_APPEALS.length);
  const withStore = renderInboxList(toReportAppeals(INBOX_APPEALS).length === INBOX_APPEALS.length ? INBOX_APPEALS : [], supervisor, store);
  expect(withStore).toContain("data-appeal-actions");
});
