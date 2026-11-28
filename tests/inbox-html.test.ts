import { expect, test } from "bun:test";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { renderInboxFilters, renderInboxList, renderInboxSummary } from "../src/web/inbox-html.ts";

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
