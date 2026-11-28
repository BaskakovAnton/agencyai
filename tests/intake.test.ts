import { expect, test } from "bun:test";
import {
  CHANNEL_TITLES,
  createIntakeStore,
  dedupeKey,
  listAppeals,
  receiveMessage,
  setStatus,
  type IntakeMessage,
} from "../src/core/intake.ts";

const msg = (over: Partial<IntakeMessage> = {}): IntakeMessage => ({
  channel: "telegram",
  externalMessageId: "1001",
  authorExternalId: "user-42",
  text: "Во дворе дома 12 не горит фонарь, прошу помочь.",
  receivedAt: "2026-01-02T10:15:00.000Z",
  ...over,
});

test("каналы названы по-русски, ключ дедупликации различает канал и сообщение", () => {
  expect(CHANNEL_TITLES.form).toContain("форма");
  expect(CHANNEL_TITLES.vk).toBe("ВКонтакте");
  expect(CHANNEL_TITLES.telegram).toBe("Telegram");
  expect(dedupeKey("vk", "5")).toBe("vk:5");
  expect(dedupeKey("vk", "5")).not.toBe(dedupeKey("ok", "5"));
});

test("первое сообщение создаёт обращение, повтор — дубль без нового сообщения", () => {
  const store = createIntakeStore();
  const first = receiveMessage(store, msg());
  expect(first.ok).toBe(true);
  if (first.ok) {
    expect(first.duplicate).toBe(false);
    expect(first.appeal.stream).toBe("operational");
    expect(first.appeal.messages.length).toBe(1);
    expect(first.appeal.publicNumber).toMatch(/^ОБ-/);
  }
  const again = receiveMessage(store, msg());
  expect(again.ok).toBe(true);
  if (again.ok) expect(again.duplicate).toBe(true);
  expect(listAppeals(store).length).toBe(1);
  expect(listAppeals(store)[0]?.messages.length).toBe(1);
});

test("второе сообщение того же автора в том же канале попадает в то же обращение", () => {
  const store = createIntakeStore();
  receiveMessage(store, msg());
  const next = receiveMessage(store, msg({ externalMessageId: "1002", text: "Дополняю: фонарь у второго подъезда." }));
  expect(next.ok).toBe(true);
  if (next.ok) expect(next.appeal.messages.length).toBe(2);
  expect(listAppeals(store).length).toBe(1);
});

test("пустое сообщение отклоняется с понятной причиной", () => {
  const store = createIntakeStore();
  const result = receiveMessage(store, msg({ text: "   " }));
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.reason).toContain("пуст");
  expect(listAppeals(store).length).toBe(0);
});

test("официальное обращение требует идентификации и получает срок", () => {
  const store = createIntakeStore();
  const withoutId = receiveMessage(store, msg({ stream: "official", channel: "form", externalMessageId: "form-1" }));
  expect(withoutId.ok).toBe(false);
  const withId = receiveMessage(store, msg({ stream: "official", channel: "form", externalMessageId: "form-2", identifiedBy: "ЕСИА:12345" }));
  expect(withId.ok).toBe(true);
  if (withId.ok) {
    expect(withId.appeal.stream).toBe("official");
    expect(withId.appeal.identifiedBy).toBe("ЕСИА:12345");
    expect(withId.appeal.dueAt).toBe("2026-02-01T10:15:00.000Z");
  }
});

test("фильтры по каналу, потоку и статусу, смена статуса и исполнителя", () => {
  const store = createIntakeStore();
  receiveMessage(store, msg());
  receiveMessage(store, msg({ channel: "vk", externalMessageId: "vk-1", authorExternalId: "vk-user" }));
  expect(listAppeals(store, { channel: "vk" }).length).toBe(1);
  expect(listAppeals(store, { stream: "operational" }).length).toBe(2);
  const number = listAppeals(store)[0]?.publicNumber ?? "";
  expect(setStatus(store, number, "in_progress", "помощник-1").ok).toBe(true);
  expect(listAppeals(store, { status: "in_progress" }).length).toBe(1);
  expect(listAppeals(store, { status: "in_progress" })[0]?.assignee).toBe("помощник-1");
});

test("неизвестный номер обращения — понятная ошибка, а не выдуманная запись", () => {
  const store = createIntakeStore();
  expect(setStatus(store, "ОБ-9999", "closed", "помощник-1").ok).toBe(false);
});
