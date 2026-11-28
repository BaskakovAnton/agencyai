import { expect, test } from "bun:test";
import { createAuditLog, listAudit, recordAudit, AUDIT_DETAIL_MAX } from "../src/core/audit.ts";

const at = "2026-01-02T10:00:00.000Z";

test("журнал: записи добавляются в конец и не перезаписываются", () => {
  const log = createAuditLog();
  recordAudit(log, { at, actorId: "помощник-1", actorRole: "assistant", action: "view", entity: "appeal", entityId: "ОБ-1001" });
  recordAudit(log, { at: "2026-01-02T10:05:00.000Z", actorId: "руководитель", actorRole: "supervisor", action: "assign", entity: "appeal", entityId: "ОБ-1001", details: "назначен помощник-1" });
  expect(log.entries.length).toBe(2);
  expect(log.entries[0]?.action).toBe("view");
  expect(log.entries[1]?.action).toBe("assign");
  expect(log.entries[1]?.details).toContain("помощник-1");
});

test("журнал: длинные пояснения обрезаются, персональные данные не место в журнале", () => {
  const log = createAuditLog();
  const long = "я".repeat(AUDIT_DETAIL_MAX + 50);
  recordAudit(log, { at, actorId: "помощник-1", actorRole: "assistant", action: "view", entity: "appeal", entityId: "ОБ-1001", details: long });
  const details = log.entries[0]?.details ?? "";
  expect(details.length).toBeLessThanOrEqual(AUDIT_DETAIL_MAX);
});

test("журнал: выборка по актору и действию", () => {
  const log = createAuditLog();
  recordAudit(log, { at, actorId: "помощник-1", actorRole: "assistant", action: "view", entity: "appeal", entityId: "ОБ-1001" });
  recordAudit(log, { at, actorId: "помощник-2", actorRole: "assistant", action: "reply", entity: "appeal", entityId: "ОБ-1002" });
  recordAudit(log, { at, actorId: "руководитель", actorRole: "supervisor", action: "assign", entity: "appeal", entityId: "ОБ-1001" });
  expect(listAudit(log, { actorId: "помощник-1" }).length).toBe(1);
  expect(listAudit(log, { action: "assign" }).length).toBe(1);
  expect(listAudit(log, { entityId: "ОБ-1001" }).length).toBe(2);
  expect(listAudit(log).length).toBe(3);
});

test("журнал: запись без актора отклоняется", () => {
  const log = createAuditLog();
  expect(() => recordAudit(log, { at, actorId: "", actorRole: "assistant", action: "view", entity: "appeal", entityId: "ОБ-1001" })).toThrow();
  expect(log.entries.length).toBe(0);
});
