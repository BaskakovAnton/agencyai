import { OPERATORS, operatorById, visibleAppeals, type Operator } from "../core/access.ts";
import { createAuditLog, recordAudit } from "../core/audit.ts";
import { createIndexedDbBackend } from "./local-data.ts";
import { filterInbox, type InboxDataAppeal, type InboxDataFilter } from "../core/inbox-shape.ts";
import { renderInboxAudit, renderInboxFilters, renderInboxList, renderInboxNotice, renderInboxOperators, renderInboxSummary } from "./inbox-html.ts";
import { resolveInboxSource, SOURCE_TITLES, type InboxSource } from "./inbox-source.ts";

/** Экран «Входящие»: данные грузятся файлом, видимость и права зависят от оператора. */
export const mountInbox = (root: HTMLElement): void => {
  let operator: Operator = OPERATORS[2] as Operator;
  let filter: InboxDataFilter = {};
  const audit = createAuditLog();
  let items: readonly InboxDataAppeal[] | null = null;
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
    const visible = visibleAppeals(operator, filterInbox(items, filter));
    root.innerHTML =
      '<section class="inbox" data-inbox>' +
      renderInboxSummary(visible) +
      renderInboxOperators(operator.id) +
      renderInboxNotice(operator, visible.length) +
      renderInboxFilters(filter) +
      renderInboxList(visible) +
      renderInboxAudit(operator, audit.entries) +
      '<p class="muted" data-inbox-source>' + SOURCE_TITLES[source] + "</p>" +
      '<p class="muted inbox-note">Прототип: записи демонстрационные (файл <code>inbox.json</code>, в бандл не входит), права — из <code>src/core/access.ts</code>, журнал ведётся в памяти страницы. ' +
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

  const load = (): void => {
    void resolveInboxSource(createIndexedDbBackend()).then((result) => {
      source = result.source;
      if (result.source === "failed") failure = result.reason;
      else {
        failure = "";
        items = result.appeals;
      }
      paint();
    });
  };

  paint();
  load();
};
