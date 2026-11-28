import { OPERATORS, operatorById, visibleAppeals, type Operator } from "../core/access.ts";
import { createAuditLog, recordAudit } from "../core/audit.ts";
import { inboxFiltered, type InboxFilter } from "../data/inbox-demo.ts";
import { renderInboxAudit, renderInboxFilters, renderInboxList, renderInboxNotice, renderInboxOperators, renderInboxSummary } from "./inbox-html.ts";

/** Экран «Входящие»: видимость и права зависят от выбранного оператора. */
export const mountInbox = (root: HTMLElement): void => {
  let operator: Operator = OPERATORS[2] as Operator;
  let filter: InboxFilter = {};
  const audit = createAuditLog();

  const paint = (): void => {
    const visible = visibleAppeals(operator, inboxFiltered(filter));
    root.innerHTML =
      '<section class="inbox" data-inbox>' +
      renderInboxSummary(visible) +
      renderInboxOperators(operator.id) +
      renderInboxNotice(operator, visible.length) +
      renderInboxFilters(filter) +
      renderInboxList(visible) +
      renderInboxAudit(operator, audit.entries) +
      '<p class="muted inbox-note">Прототип: записи демонстрационные, права — из <code>src/core/access.ts</code>, журнал ведётся в памяти страницы. ' +
      "Приём ведёт заглушка <code>bun run api:serve</code>.</p></section>";
  };

  root.addEventListener("click", (event) => {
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
        paint();
      }
      return;
    }
    const group = target.dataset.inboxFilter as "channel" | "stream" | "status";
    const value = target.dataset.inboxValue ?? "";
    filter = { ...filter, [group]: value === "" ? undefined : value };
    paint();
  });

  paint();
};
