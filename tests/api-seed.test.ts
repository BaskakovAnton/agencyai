import { expect, test } from "bun:test";
import { parseInboxData } from "../src/core/inbox-shape.ts";
import { toIntakeStore } from "../src/core/inbox-shape.ts";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { createOutbox } from "../src/core/outbox.ts";
import { createAuditLog } from "../src/core/audit.ts";
import { handleRequest } from "../scripts/api-server.ts";

test("файл экранов и набор API — одни и те же данные", async () => {
  const fromFile = parseInboxData(await Bun.file("demo/inbox.json").text());
  expect(fromFile).not.toBeNull();
  expect(fromFile?.length).toBe(INBOX_APPEALS.length);
  expect(fromFile?.map((item) => item.publicNumber)).toEqual(INBOX_APPEALS.map((item) => item.publicNumber));
});

test("API засеян тем же набором: список и статусы совпадают с экранами", async () => {
  const store = toIntakeStore(INBOX_APPEALS);
  const response = await handleRequest(new Request("http://local/api/appeals"), store, createOutbox(), createAuditLog());
  expect(response.status).toBe(200);
  const body = (await response.json()) as { total: number; items: { publicNumber: string; status: string; channel: string; assignee: string }[] };
  expect(body.total).toBe(INBOX_APPEALS.length);
  expect(body.items.map((item) => item.publicNumber)).toEqual(INBOX_APPEALS.map((item) => item.publicNumber));
  for (let index = 0; index < INBOX_APPEALS.length; index += 1) {
    expect(body.items[index]?.status).toBe(INBOX_APPEALS[index]?.status);
    expect(body.items[index]?.channel).toBe(INBOX_APPEALS[index]?.channel);
    expect(body.items[index]?.assignee).toBe(INBOX_APPEALS[index]?.assignee);
  }
});

test("действия помощника в API видны в том же хранилище, что у экранов", async () => {
  const store = toIntakeStore(INBOX_APPEALS);
  const outbox = createOutbox();
  const audit = createAuditLog();
  const moved = await handleRequest(
    new Request("http://local/api/appeals/ОБ-1001/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "take_to_work", assignee: "assistant-1" }),
    }),
    store,
    outbox,
    audit,
  );
  expect(moved.status).toBe(200);
  const single = (await (await handleRequest(new Request("http://local/api/appeals/ОБ-1001"), store, outbox, audit)).json()) as { status: string; assignee: string };
  expect(single.status).toBe("in_progress");
  expect(single.assignee).toBe("assistant-1");
});
