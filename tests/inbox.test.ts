import { expect, test } from "bun:test";
import { INBOX_APPEALS, inboxCounts, inboxFiltered } from "../src/data/inbox-demo.ts";
import { CHANNEL_TITLES, type ChannelId } from "../src/core/intake.ts";

test("демо-набор входящих: все каналы и оба потока представлены", () => {
  const channels = new Set(INBOX_APPEALS.map((item) => item.channel));
  for (const channel of Object.keys(CHANNEL_TITLES) as ChannelId[]) expect(channels.has(channel)).toBe(true);
  const streams = new Set(INBOX_APPEALS.map((item) => item.stream));
  expect(streams.has("official")).toBe(true);
  expect(streams.has("operational")).toBe(true);
});

test("записи корректны: номер, тема, дата, статус и срок по потоку", () => {
  for (const item of INBOX_APPEALS) {
    expect(item.publicNumber).toMatch(/^ОБ-\d{4}$/);
    expect(item.subject.trim().length).toBeGreaterThan(4);
    expect(Number.isFinite(Date.parse(item.receivedAt))).toBe(true);
    expect(["new", "in_progress", "waiting_citizen", "answered", "closed", "spam"]).toContain(item.status);
    if (item.stream === "official") expect(item.dueAt).not.toBe("");
    else expect(item.dueAt).toBe("");
  }
  const numbers = INBOX_APPEALS.map((item) => item.publicNumber);
  expect(new Set(numbers).size).toBe(numbers.length);
});

test("фильтры по каналу, потоку и статусу сужают выборку", () => {
  const all = inboxFiltered({});
  expect(all.length).toBe(INBOX_APPEALS.length);
  const vk = inboxFiltered({ channel: "vk" });
  expect(vk.length).toBeGreaterThan(0);
  expect(vk.every((item) => item.channel === "vk")).toBe(true);
  const official = inboxFiltered({ stream: "official" });
  expect(official.length).toBeGreaterThan(0);
  expect(official.every((item) => item.stream === "official")).toBe(true);
  const fresh = inboxFiltered({ status: "new" });
  expect(fresh.every((item) => item.status === "new")).toBe(true);
  expect(inboxFiltered({ channel: "vk", stream: "official" }).length).toBeLessThanOrEqual(vk.length);
});

test("сводка считает каналы и потоки без выдуманных нулей", () => {
  const counts = inboxCounts(INBOX_APPEALS);
  const total = Object.values(counts.byChannel).reduce((sum, value) => sum + value, 0);
  expect(total).toBe(INBOX_APPEALS.length);
  expect(counts.byStream.official + counts.byStream.operational).toBe(INBOX_APPEALS.length);
  expect(counts.byStatus.new).toBeGreaterThan(0);
});
