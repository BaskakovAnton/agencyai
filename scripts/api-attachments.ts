/**
 * Вложения: правила файлов и вердикт проверки. В прототипе список держится в памяти процесса
 * (в рабочей версии — таблица attachments и объектное хранилище).
 */
import { ATTACHMENT_LIMITS, canExposeAttachment, checkAttachment, createScanRecord, markScan, type ScanRecord, type ScanStatus } from "../src/core/guard.ts";
import { canSeeAppeal, type Operator } from "../src/core/access.ts";
import { recordAudit, type AuditLog } from "../src/core/audit.ts";
import type { IntakeStore } from "../src/core/intake.ts";
import { json, readJson } from "./api-handlers.ts";

const nowIso = (): string => new Date().toISOString();
const attachmentsByAppeal = new Map<string, ScanRecord[]>();
const attachmentById = new Map<string, ScanRecord>();

export const uploadAttachment = async (
  request: Request,
  store: IntakeStore,
  number: string,
  operator: Operator,
  audit: AuditLog,
): Promise<Response> => {
  const appeal = store.appeals.find((item) => item.publicNumber === number);
  if (appeal === undefined) return json({ error: "Обращение не найдено." }, 404);
  if (!canSeeAppeal(operator, appeal)) return json({ error: "Обращение не назначено на вас." }, 403);
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const input = { name: String(body.name ?? ""), mime: String(body.mime ?? ""), size: Number(body.size ?? 0) };
  const existing = attachmentsByAppeal.get(number) ?? [];
  const check = checkAttachment(input, existing.length);
  if (!check.ok) return json({ error: check.reason }, 400);
  const record = createScanRecord(input);
  attachmentsByAppeal.set(number, [...existing, record]);
  attachmentById.set(record.id, record);
  recordAudit(audit, {
    at: nowIso(),
    actorId: operator.id,
    actorRole: operator.role,
    action: "upload",
    entity: "appeal",
    entityId: number,
    details: "файл: " + record.name + ", лимит " + ATTACHMENT_LIMITS.maxCount,
  });
  return json({ id: record.id, name: record.name, status: record.status }, 201);
};

export const downloadAttachment = (id: string): Response => {
  const record = attachmentById.get(id);
  if (record === undefined) return json({ error: "Вложение не найдено." }, 404);
  if (!canExposeAttachment(record)) {
    return json({ error: record.status === "infected" ? "Файл заражён и не выдаётся." : "Файл ещё не проверен: проверка не завершена." }, 409);
  }
  return json({ id: record.id, name: record.name, mime: record.mime, size: record.size, status: record.status });
};

export const scanAttachment = async (request: Request, id: string): Promise<Response> => {
  const record = attachmentById.get(id);
  if (record === undefined) return json({ error: "Вложение не найдено." }, 404);
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const status = String(body.status ?? "pending") as ScanStatus;
  markScan(record, status);
  return json({ id: record.id, status: record.status });
};
