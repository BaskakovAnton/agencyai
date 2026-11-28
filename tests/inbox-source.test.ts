import { expect, test } from "bun:test";
import type { ReportAppeal } from "../src/core/appeals-report.ts";
import { toInboxDataAppeals } from "../src/core/inbox-shape.ts";
import { createMemoryBackend } from "../src/core/storage-backend.ts";
import { createSnapshot, serializeSnapshot } from "../src/core/workspace-state.ts";
import { resolveInboxSource } from "../src/web/inbox-source.ts";

const appeal: ReportAppeal = {
  publicNumber: "ОБ-9001",
  channel: "form",
  stream: "official",
  status: "new",
  createdAt: "2026-01-02T09:00:00.000Z",
  dueAt: "2026-02-01T09:00:00.000Z",
  citizenName: "Иванов Иван",
  subject: "Проверка сохранённого состояния",
  assignee: "",
};

test("обратное преобразование: снимок возвращается в форму набора", () => {
  const items = toInboxDataAppeals([appeal]);
  expect(items.length).toBe(1);
  expect(items[0]?.receivedAt).toBe(appeal.createdAt);
  expect(items[0]?.citizen).toBe(appeal.citizenName);
  expect(items[0]?.subject).toBe(appeal.subject);
});

test("без сохранения показывается демонстрационный набор", async () => {
  const result = await resolveInboxSource(createMemoryBackend(), async () => ({ ok: true, appeals: [{ ...appeal, citizenName: "Демо", citizen: "Демо", receivedAt: appeal.createdAt }] }));
  expect(result.source).toBe("demo");
  expect(result.appeals.length).toBe(1);
});

test("сохранённое состояние важнее демонстрационного набора", async () => {
  const backend = createMemoryBackend(serializeSnapshot(createSnapshot([appeal], "2026-01-02T12:00:00.000Z")));
  const result = await resolveInboxSource(backend, async () => ({ ok: false, reason: "файл недоступен" }));
  expect(result.source).toBe("saved");
  expect(result.appeals[0]?.publicNumber).toBe("ОБ-9001");
  expect(result.appeals[0]?.citizen).toBe("");
});

test("битый снимок не ломает экран: берём файл, а если и он недоступен — говорим причину", async () => {
  const broken = createMemoryBackend("{не json");
  const withFile = await resolveInboxSource(broken, async () => ({ ok: true, appeals: [] }));
  expect(withFile.source).toBe("demo");
  const failed = await resolveInboxSource(broken, async () => ({ ok: false, reason: "Файл данных недоступен." }));
  expect(failed.source).toBe("failed");
  expect(failed.reason).toContain("недоступен");
});
