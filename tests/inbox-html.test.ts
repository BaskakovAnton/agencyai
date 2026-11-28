import { expect, test } from "bun:test";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { OPERATORS, operatorById, visibleAppeals } from "../src/core/access.ts";
import { renderInboxAudit, renderInboxFilters, renderInboxList, renderInboxNotice, renderInboxOperators, renderInboxSummary } from "../src/web/inbox-html.ts";

test("сводка называет каналы, потоки и статусы текстом", () => {
  const html = renderInboxSummary(INBOX_APPEALS);
  expect(html).toContain("Входящие");
  expect(html).toContain("ВКонтакте");
  expect(html).toContain("Telegram");
  expect(html).toContain("официальн");
  expect(html).toContain("оперативн");
});

test("фильтры: все каналы, оба потока и статусы доступны кнопками", () => {
  const html = renderInboxFilters({});
  for (const label of ["Все каналы", "Веб-форма", "ВКонтакте", "Одноклассники", "MAX", "Telegram", "WhatsApp"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("Официальные");
  expect(html).toContain("Оперативные");
  expect(html).toContain('data-inbox-filter="channel"');
  expect(html).toContain('data-inbox-filter="stream"');
  expect(html).toContain('data-inbox-filter="status"');
  expect(html).toContain('aria-pressed="true"');
});

test("список: канал подписан словом, а не только цветом; есть срок у официальных", () => {
  const html = renderInboxList(INBOX_APPEALS);
  expect(html).toContain("data-inbox-list");
  expect((html.match(/data-inbox-row=/g) ?? []).length).toBe(INBOX_APPEALS.length);
  expect(html).toContain("ОБ-");
  expect(html).toContain("В работе");
  expect(html).toContain("до ");
});

test("пустая выборка объясняется текстом, а не пустым экраном", () => {
  const html = renderInboxList([]);
  expect(html).toContain("data-empty-state");
  expect(html).toContain("Ничего не найдено");
});

test("операторы: переключатель и подпись видимости", () => {
  const html = renderInboxOperators("assistant-1");
  for (const operator of OPERATORS) expect(html).toContain('data-inbox-operator="' + operator.id + '"');
  expect(html).toContain('aria-pressed="true"');
  const assistant = operatorById("assistant-1");
  const supervisor = operatorById("supervisor");
  if (assistant === undefined || supervisor === undefined) throw new Error("операторы не найдены");
  expect(renderInboxNotice(assistant, 5)).toContain("только назначенные");
  expect(renderInboxNotice(supervisor, 14)).toContain("все обращения");
});

test("видимость: помощник видит только свои обращения, руководитель — все", () => {
  const assistant = operatorById("assistant-1");
  const supervisor = operatorById("supervisor");
  if (assistant === undefined || supervisor === undefined) throw new Error("операторы не найдены");
  const mine = visibleAppeals(assistant, INBOX_APPEALS);
  expect(mine.length).toBeGreaterThan(0);
  expect(mine.length).toBeLessThan(INBOX_APPEALS.length);
  expect(mine.every((item) => item.assignee === assistant.id)).toBe(true);
  expect(visibleAppeals(supervisor, INBOX_APPEALS).length).toBe(INBOX_APPEALS.length);
});

test("журнал доступа: панель только у руководителя", () => {
  const entries = [
    { at: "2026-01-02T10:00:00.000Z", actorId: "assistant-1", actorRole: "assistant", action: "view" as const, entity: "appeal", entityId: "ОБ-1001", details: "" },
  ];
  const assistant = operatorById("assistant-1");
  const supervisor = operatorById("supervisor");
  if (assistant === undefined || supervisor === undefined) throw new Error("операторы не найдены");
  expect(renderInboxAudit(assistant, entries)).toBe("");
  const html = renderInboxAudit(supervisor, entries);
  expect(html).toContain("data-inbox-audit");
  expect(html).toContain("ОБ-1001");
  expect(html).toContain("Помощник 1");
});
