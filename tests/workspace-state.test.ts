import { expect, test } from "bun:test";
import type { ReportAppeal } from "../src/core/appeals-report.ts";
import {
  SCHEMA_VERSION,
  anonymizeAppeals,
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
} from "../src/core/workspace-state.ts";
import { createMemoryBackend } from "../src/core/storage-backend.ts";

const appeal = (over: Partial<ReportAppeal> = {}): ReportAppeal => ({
  publicNumber: "ОБ-1001",
  channel: "form",
  stream: "official",
  status: "in_progress",
  createdAt: "2025-12-01T09:00:00.000Z",
  dueAt: "2025-12-31T09:00:00.000Z",
  citizenName: "Мария Иванова",
  subject: "Прошу разъяснить порядок ремонта",
  assignee: "assistant-1",
  ...over,
});

test("снимок обезличивает жителей и несёт версию схемы", () => {
  const snapshot = createSnapshot([appeal()], "2026-01-02T12:00:00.000Z");
  expect(snapshot.version).toBe(SCHEMA_VERSION);
  expect(snapshot.savedAt).toBe("2026-01-02T12:00:00.000Z");
  expect(snapshot.appeals.length).toBe(1);
  expect(snapshot.appeals[0]?.citizenName).toBe("");
  expect(JSON.stringify(snapshot)).not.toContain("Мария");
  const anonymized = anonymizeAppeals([appeal()]);
  expect(anonymized[0]?.subject).toBe("Прошу разъяснить порядок ремонта");
  expect(anonymized[0]?.publicNumber).toBe("ОБ-1001");
});

test("сериализация и разбор — круговорот без потерь", () => {
  const snapshot = createSnapshot([appeal(), appeal({ publicNumber: "ОБ-1002" })], "2026-01-02T12:00:00.000Z");
  const parsed = parseSnapshot(serializeSnapshot(snapshot));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.snapshot.version).toBe(SCHEMA_VERSION);
    expect(parsed.snapshot.appeals.length).toBe(2);
    expect(parsed.snapshot.appeals[1]?.publicNumber).toBe("ОБ-1002");
  }
});

test("разбор отказывает на мусоре, чужой форме и другой версии схемы", () => {
  const badJson = parseSnapshot("{не json");
  expect(badJson.ok).toBe(false);
  if (!badJson.ok) expect(badJson.code).toBe("bad-json");
  const badShape = parseSnapshot(JSON.stringify({ version: SCHEMA_VERSION, savedAt: 5, appeals: "нет" }));
  expect(badShape.ok).toBe(false);
  if (!badShape.ok) expect(badShape.code).toBe("bad-shape");
  const otherVersion = parseSnapshot(JSON.stringify({ version: SCHEMA_VERSION + 1, savedAt: "2026-01-02T12:00:00.000Z", appeals: [] }));
  expect(otherVersion.ok).toBe(false);
  if (!otherVersion.ok) {
    expect(otherVersion.code).toBe("version");
    expect(otherVersion.reason).toContain("версии схемы");
  }
});

test("пустое хранилище и запись-чтение-очистка в памяти", async () => {
  const backend = createMemoryBackend();
  expect(await backend.read()).toBeNull();
  await backend.write("данные");
  expect(await backend.read()).toBe("данные");
  await backend.clear();
  expect(await backend.read()).toBeNull();
  const prepared = createMemoryBackend("готовое");
  expect(await prepared.read()).toBe("готовое");
});

test("снимок несёт рабочее пространство орг-модели и версию 2", () => {
  const snapshot = createSnapshot([appeal()], "2026-01-02T12:00:00.000Z", JSON.stringify({ departments: ["УК-1"], step: 3 }));
  expect(snapshot.version).toBe(SCHEMA_VERSION);
  expect(snapshot.workspace).toContain("УК-1");
  const parsed = parseSnapshot(serializeSnapshot(snapshot));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) expect(parsed.snapshot.workspace).toContain("УК-1");
  expect(createSnapshot([appeal()], "2026-01-02T12:00:00.000Z").workspace).toBe("");
  expect(parseSnapshot(serializeSnapshot(createSnapshot([appeal()], "2026-01-02T12:00:00.000Z"))).ok).toBe(true);
});

test("файл прежней версии отклоняется с причиной про версию схемы", () => {
  const parsed = parseSnapshot(JSON.stringify({ version: 1, savedAt: "2026-01-02T12:00:00.000Z", appeals: [] }));
  expect(parsed.ok).toBe(false);
  if (!parsed.ok) {
    expect(parsed.code).toBe("version");
    expect(parsed.reason).toContain("версии схемы");
  }
});
