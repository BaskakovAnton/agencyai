/**
 * Доступ и журнал для заглушки приёма: кто что видит, кто что меняет.
 * Правила — в src/core/access.ts, записи — в src/core/audit.ts (только добавление).
 */
import { OPERATORS, canAssign, canChangeStatus, canSeeAppeal, canSeeAudit, operatorById, visibleAppeals, type Operator } from "../src/core/access.ts";
import { recordAudit, type AuditLog } from "../src/core/audit.ts";
import { buildTelegramReply } from "../src/core/channels/telegram.ts";
import { buildVkReply } from "../src/core/channels/vk.ts";
import { replyMode } from "../src/core/channels/whatsapp.ts";
import { buildAppealsReport, reportToCsv } from "../src/core/appeals-report.ts";
import { buildReminders } from "../src/core/reminders.ts";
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

/** Отчёт по обращениям: сводка за период и выгрузка CSV. Видимость — та же, что у списка. */
export const reportResponse = (store: IntakeStore, operator: Operator, url: URL, audit: AuditLog): Response => {
  const now = url.searchParams.get("now") ?? nowIso();
  const to = url.searchParams.get("to") ?? now.slice(0, 10);
  const from = url.searchParams.get("from") ?? new Date(Date.parse(to) - 30 * 86_400_000).toISOString().slice(0, 10);
  const report = buildAppealsReport(visibleAppeals(operator, store.appeals), { from, to }, now);
  if (url.searchParams.get("format") === "csv") {
    recordAudit(audit, {
      at: nowIso(),
      actorId: operator.id,
      actorRole: operator.role,
      action: "export",
      entity: "report",
      entityId: from + ".." + to,
      details: "выгрузка CSV, строк: " + report.rows.length,
    });
    return new Response(reportToCsv(report), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="appeals-report.csv"',
      },
    });
  }
  return json(report);
};

/**
 * Уже разосланные напоминания ищем в журнале: он и есть источник истины о рассылке.
 * День зашит в сам ключ (kind:номер:день), поэтому сравнивать отметки времени не нужно —
 * в журнале остаётся настоящий момент отправки, а не логический день расчёта.
 */
const sentKeysOf = (audit: AuditLog): ReadonlySet<string> =>
  new Set(audit.entries.filter((entry) => entry.action === "notify").map((entry) => entry.entityId));

export const remindersResponse = (store: IntakeStore, operator: Operator, url: URL, audit: AuditLog): Response => {
  const now = url.searchParams.get("now") ?? nowIso();
  const items = buildReminders(visibleAppeals(operator, store.appeals), now, sentKeysOf(audit));
  return json({ total: items.length, items });
};

/** Прогон рассылки: напоминания уходят получателям, факт отправки пишется в журнал. */
export const dispatchReminders = (store: IntakeStore, operator: Operator, url: URL, audit: AuditLog): Response => {
  const now = url.searchParams.get("now") ?? nowIso();
  const items = buildReminders(visibleAppeals(operator, store.appeals), now, sentKeysOf(audit));
  for (const reminder of items) {
    recordAudit(audit, {
      at: nowIso(),
      actorId: operator.id,
      actorRole: operator.role,
      action: "notify",
      entity: "appeal",
      entityId: reminder.dedupeKey,
      details: reminder.kind + " → " + reminder.recipientId,
    });
  }
  return json({ sent: items.length, items });
};
