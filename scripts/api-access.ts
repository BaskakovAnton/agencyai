/**
 * Доступ и журнал для заглушки приёма: кто что видит, кто что меняет.
 * Правила — в src/core/access.ts, записи — в src/core/audit.ts (только добавление).
 */
import { OPERATORS, canAssign, canChangeStatus, canSeeAppeal, canSeeAudit, operatorById, visibleAppeals, type Operator } from "../src/core/access.ts";
import { recordAudit, type AuditLog } from "../src/core/audit.ts";
import { buildTelegramReply } from "../src/core/channels/telegram.ts";
import { buildVkReply } from "../src/core/channels/vk.ts";
import { replyMode } from "../src/core/channels/whatsapp.ts";
import { ATTACHMENT_LIMITS, canExposeAttachment, checkAttachment, createScanRecord, markScan, type ScanRecord, type ScanStatus } from "../src/core/guard.ts";
import { listAppeals, setStatus, type AppealStatus, type AppealStream, type ChannelId, type IntakeFilter, type IntakeStore } from "../src/core/intake.ts";
import { enqueue, type Outbox, type OutboxPayload } from "../src/core/outbox.ts";
import { json, readJson } from "./api-handlers.ts";

export const OPERATOR_HEADER = "x-operator";

/** Без заголовка запрос считается действием руководителя: так работают тесты и демонстрация. */
export const operatorOf = (request: Request): Operator =>
  operatorById(request.headers.get(OPERATOR_HEADER) ?? "") ?? (OPERATORS[2] as Operator);

const nowIso = (): string => new Date().toISOString();

/** Ответ в канал: у WhatsApp вне 24-часового окна свободный текст запрещён — уходит шаблон. */
export const replyPayload = (channel: ChannelId, peer: string, text: string, mode: "free" | "template"): OutboxPayload => {
  if (channel === "telegram") return buildTelegramReply(text);
  if (channel === "vk") return buildVkReply(peer, text);
  if (channel === "whatsapp") {
    return mode === "template"
      ? { method: "POST /messages (template)", body: JSON.stringify({ to: peer, template: "appeal_status", text }) }
      : { method: "POST /messages", body: JSON.stringify({ to: peer, type: "text", text }) };
  }
  if (channel === "max") return { method: "POST /messages", body: JSON.stringify({ text }) };
  if (channel === "ok") return { method: "messages.send", body: JSON.stringify({ text }) };
  return { method: "email", body: JSON.stringify({ to: peer, text }) };
};

export const listVisible = (store: IntakeStore, operator: Operator, filter: IntakeFilter) =>
  visibleAppeals(operator, listAppeals(store, filter));

export const getAppeal = (store: IntakeStore, number: string, operator: Operator, audit: AuditLog): Response => {
  const found = store.appeals.find((appeal) => appeal.publicNumber === number);
  if (found === undefined) return json({ error: "Обращение не найдено." }, 404);
  if (!canSeeAppeal(operator, found)) return json({ error: "Обращение не назначено на вас." }, 403);
  recordAudit(audit, { at: nowIso(), actorId: operator.id, actorRole: operator.role, action: "view", entity: "appeal", entityId: number });
  return json(found);
};

export const changeStatus = async (
  request: Request,
  store: IntakeStore,
  number: string,
  operator: Operator,
  audit: AuditLog,
): Promise<Response> => {
  const found = store.appeals.find((appeal) => appeal.publicNumber === number);
  if (found === undefined) return json({ error: "Обращение не найдено." }, 404);
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const assignee = typeof body.assignee === "string" ? body.assignee : "";
  if (assignee !== "" && assignee !== found.assignee) {
    const right = canAssign(operator, found);
    if (!right.ok) return json({ error: right.reason }, 403);
  }
  const right = canChangeStatus(operator, found);
  if (!right.ok) return json({ error: right.reason }, 403);
  const status = String(body.status ?? "new") as AppealStatus;
  const result = setStatus(store, number, status, assignee);
  if (!result.ok) return json({ error: "Обращение не найдено." }, 404);
  recordAudit(audit, {
    at: nowIso(),
    actorId: operator.id,
    actorRole: operator.role,
    action: "status",
    entity: "appeal",
    entityId: number,
    details: "статус: " + status + (assignee === "" ? "" : ", исполнитель: " + assignee),
  });
  return json({ publicNumber: number, status: result.appeal?.status ?? "", assignee: result.appeal?.assignee ?? "" });
};

export const sendReply = async (
  request: Request,
  store: IntakeStore,
  outbox: Outbox,
  number: string,
  operator: Operator,
  audit: AuditLog,
): Promise<Response> => {
  const found = store.appeals.find((appeal) => appeal.publicNumber === number);
  if (found === undefined) return json({ error: "Обращение не найдено." }, 404);
  const right = canChangeStatus(operator, found);
  if (!right.ok) return json({ error: right.reason }, 403);
  const body = await readJson(request);
  if (body === null) return json({ error: "Ожидается JSON." }, 400);
  const text = String(body.text ?? "").trim();
  if (text === "") return json({ error: "Пустой текст ответа." }, 400);
  const at = nowIso();
  const lastInboundAt = found.messages.at(-1)?.receivedAt ?? "";
  const mode = found.channel === "whatsapp" ? replyMode(lastInboundAt, at) : "free";
  const peer = found.messages.at(-1)?.authorExternalId ?? found.contact;
  const payload = replyPayload(found.channel, peer, text, mode);
  const item = enqueue(outbox, number, found.channel, payload, at);
  recordAudit(audit, {
    at,
    actorId: operator.id,
    actorRole: operator.role,
    action: "reply",
    entity: "appeal",
    entityId: number,
    details: "канал: " + found.channel + ", режим: " + mode,
  });
  return json({ queued: true, mode, itemId: item.id, method: payload.method });
};

export const auditResponse = (request: Request, audit: AuditLog): Response => {
  const right = canSeeAudit(operatorOf(request));
  if (!right.ok) return json({ error: right.reason }, 403);
  return json({ entries: audit.entries });
};

/**
 * Вложения: правила файлов и вердикт проверки. В прототипе список держится в памяти процесса
 * (в рабочей версии — таблица attachments и объектное хранилище).
 */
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
