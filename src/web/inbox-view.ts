import { OPERATORS, operatorById, visibleAppeals, type Operator } from "../core/access.ts";
import { createAuditLog, recordAudit } from "../core/audit.ts";
import { createIndexedDbBackend, loadAuditLog, saveAuditLog } from "./local-data.ts";
import { filterInbox, toInboxDataAppeals, toIntakeStore, type InboxDataAppeal, type InboxDataFilter } from "../core/inbox-shape.ts";
import { applyAppealAction } from "../core/appeal-actions.ts";
import type { IntakeStore } from "../core/intake.ts";
import { renderAppealActions, renderInboxAudit, renderInboxFilters, renderInboxList, renderInboxNotice, renderInboxOperators, renderInboxSummary } from "./inbox-html.ts";
import { resolveInboxSource, SOURCE_TITLES, type InboxSource } from "./inbox-source.ts";

/** Экран «Входящие»: данные грузятся файлом, видимость и права зависят от оператора. */
export const mountInbox = (root: HTMLElement): void => {
  let operator: Operator = OPERATORS[2] as Operator;
  let filter: InboxDataFilter = {};
  let audit = createAuditLog();
  let items: readonly InboxDataAppeal[] | null = null;
  let store: IntakeStore | null = null;
  let actionMessage = "";
  let failure = "";
  let source: InboxSource = "demo";

  const paint = (): void => {
    if (failure !== "") {
      root.innerHTML = '<section class="inbox" data-inbox><h1 class="inbox-title">Входящие</h1><p class="muted" data-inbox-error>' + failure + "</p></section>";
      return;
    }
    if (items === null) {
      root.innerHTML = '<section class="inbox" data-inbox><h1 class="inbox-title">Входящие</h1><p class="muted" data-inbox-loading>Загружаем данные…</p></section>';
      return;
    }
    // Действия идут через ядро приёма: показываем состояние из хранилища, а не из файла.
    // Имя appealsData, а не source: source занят меткой источника («сохранённое» или «демонстрационный набор»).
    const appealsData: readonly InboxDataAppeal[] = store === null ? (items ?? []) : toInboxDataAppeals(store.appeals);
    const visible = visibleAppeals(operator, filterInbox(appealsData, filter));
    root.innerHTML =
      '<section class="inbox" data-inbox>' +
      renderInboxSummary(visible) +
      renderInboxOperators(operator.id) +
      renderInboxNotice(operator, visible.length) +
      renderInboxFilters(filter) +
      renderInboxList(visible, operator, store) +
      renderInboxAudit(operator, audit.entries) +
      (actionMessage === "" ? "" : '<p class="inbox-action-message" data-inbox-action-message>' + actionMessage + "</p>") +
      '<p class="muted" data-inbox-source>' + SOURCE_TITLES[source] + "</p>" +
      '<p class="muted inbox-note">Прототип: записи демонстрационные (файл <code>inbox.json</code>, в бандл не входит), права — из <code>src/core/access.ts</code>, журнал доступа сохраняется в браузере. ' +
      "Приём ведёт заглушка <code>bun run api:serve</code>.</p></section>";
  };

  root.addEventListener("click", (event) => {
    const actionTarget = (event.target as Element | null)?.closest<HTMLElement>("[data-appeal-action]");
    if (actionTarget !== null && actionTarget !== undefined && store !== null) {
      const number = actionTarget.dataset.appealNumber ?? "";
      const action = actionTarget.dataset.appealAction ?? "";
      const result = applyAppealAction(store, operator, number, action as never, { assignee: operator.id });
      actionMessage = result.ok ? "Готово: " + result.auditText : "Отказ: " + result.reason;
      if (result.ok) {
        recordAudit(audit, {
          at: new Date().toISOString(),
          actorId: operator.id,
          actorRole: operator.role,
          action: "status",
          entity: "appeal",
          entityId: number,
          details: result.auditText,
        });
        void saveAuditLog(audit.entries);
      }
      paint();
      return;
    }
    const target = (event.target as Element | null)?.closest<HTMLElement>("[data-inbox-operator],[data-inbox-filter]");
    if (target === null || target === undefined) return;
    const operatorId = target.dataset.inboxOperator;
    if (operatorId !== undefined) {
      const next = operatorById(operatorId);
      if (next !== undefined) {
        operator = next;
        recordAudit(audit, {
          at: new Date().toISOString(),
          actorId: next.id,
          actorRole: next.role,
          action: "view",
          entity: "inbox",
          entityId: "",
          details: "открыт раздел «Входящие»",
        });
        void saveAuditLog(audit.entries);
        paint();
      }
      return;
    }
    const group = target.dataset.inboxFilter as "channel" | "stream" | "status";
    const value = target.dataset.inboxValue ?? "";
    filter = { ...filter, [group]: value === "" ? undefined : value };
    paint();
  });

  const load = (): void => {
    void resolveInboxSource(createIndexedDbBackend()).then((result) => {
      source = result.source;
      if (result.source === "failed") failure = result.reason;
      else {
        failure = "";
        items = result.appeals;
        store = toIntakeStore(result.appeals);
      }
      // Поднимаем сохранённый журнал доступа
      void loadAuditLog().then((entries) => {
        audit = { entries: audit.entries.concat(entries) };
        paint();
      });
    });
  };

  paint();
  load();
};
