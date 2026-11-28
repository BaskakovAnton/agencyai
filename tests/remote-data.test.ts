import { expect, test } from "bun:test";
import { parseInboxData } from "../src/core/inbox-shape.ts";
import { INBOX_APPEALS } from "../src/data/inbox-demo.ts";
import { loadInboxAppeals, resetInboxDataCache } from "../src/web/remote-data.ts";

const body = JSON.stringify(INBOX_APPEALS);
const reply = (text: string, ok = true, status = 200): typeof fetch =>
  (async () => new Response(ok ? text : "нет", { status })) as unknown as typeof fetch;

test("разбор данных: верный набор принимается, мусор и чужая форма отклоняются", () => {
  expect(parseInboxData(body)?.length).toBe(INBOX_APPEALS.length);
  expect(parseInboxData("{не json")).toBeNull();
  expect(parseInboxData(JSON.stringify({ appeals: [] }))).toBeNull();
  expect(parseInboxData(JSON.stringify([{ publicNumber: 1 }]))).toBeNull();
});

test("загрузка: успешный ответ отдаёт набор и кэширует его", async () => {
  resetInboxDataCache();
  const result = await loadInboxAppeals(reply(body));
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.appeals.length).toBe(INBOX_APPEALS.length);
  const cached = await loadInboxAppeals(reply("совсем другое"));
  expect(cached.ok).toBe(true);
  if (cached.ok) expect(cached.appeals.length).toBe(INBOX_APPEALS.length);
});

test("загрузка: отказ сервера, битый файл и обрыв связи объясняются словами", async () => {
  resetInboxDataCache();
  const missing = await loadInboxAppeals(reply("", false, 404));
  expect(missing.ok).toBe(false);
  if (!missing.ok) expect(missing.reason).toContain("недоступен");
  const broken = await loadInboxAppeals(reply("{не json"));
  expect(broken.ok).toBe(false);
  if (!broken.ok) expect(broken.reason).toContain("повреждён");
  const offline = (async () => {
    throw new Error("нет сети");
  }) as unknown as typeof fetch;
  const failed = await loadInboxAppeals(offline);
  expect(failed.ok).toBe(false);
  if (!failed.ok) expect(failed.reason).toContain("Не удалось загрузить");
});
