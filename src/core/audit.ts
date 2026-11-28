/**
 * Журнал доступа: только добавление записей, без правок и удаления.
 * В журнал попадают идентификаторы и короткие пояснения, но не тексты обращений.
 */
export const AUDIT_DETAIL_MAX = 120;

export type AuditAction = "view" | "assign" | "status" | "reply" | "upload" | "export" | "notify" | "login";

export interface AuditEntry {
  readonly at: string;
  readonly actorId: string;
  readonly actorRole: string;
  readonly action: AuditAction;
  readonly entity: string;
  readonly entityId: string;
  readonly details: string;
}

export interface AuditLog {
  readonly entries: AuditEntry[];
}

export interface AuditInput {
  readonly at: string;
  readonly actorId: string;
  readonly actorRole: string;
  readonly action: AuditAction;
  readonly entity: string;
  readonly entityId: string;
  readonly details?: string;
}

export interface AuditFilter {
  readonly actorId?: string;
  readonly action?: AuditAction;
  readonly entityId?: string;
}

export const createAuditLog = (): AuditLog => ({ entries: [] });

export const recordAudit = (log: AuditLog, input: AuditInput): AuditEntry => {
  if (input.actorId.trim() === "") throw new Error("Запись журнала без актора запрещена.");
  const entry: AuditEntry = {
    at: input.at,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    details: (input.details ?? "").slice(0, AUDIT_DETAIL_MAX),
  };
  log.entries.push(entry);
  return entry;
};

export const listAudit = (log: AuditLog, filter: AuditFilter = {}): readonly AuditEntry[] =>
  log.entries.filter(
    (entry) =>
      (filter.actorId === undefined || entry.actorId === filter.actorId) &&
      (filter.action === undefined || entry.action === filter.action) &&
      (filter.entityId === undefined || entry.entityId === filter.entityId),
  );
