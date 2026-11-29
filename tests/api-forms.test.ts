/** Формы и защита от потока — разбито из tests/api-server.test.ts (T-1). */
import { expect, test } from "bun:test";
import { createIntakeStore, createOutbox, createAuditLog, handleRequest, CAPTCHA_AFTER, createRateLimiter, RATE_LIMITS, json, operational } from "./api-fixtures.ts";

test("форма: оперативное сообщение принимается, неверные данные отклоняются с причинами", async () => {
  const store = createIntakeStore();
  const ok = await handleRequest(json(operational), store);
  expect(ok.status).toBe(201);
  const created = (await ok.json()) as { publicNumber: string; stream: string; dueAt: string };
  expect(created.publicNumber).toMatch(/^ОБ-/);
  expect(created.stream).toBe("operational");
  expect(created.dueAt).toBe("");

  const bad = await handleRequest(json({ ...operational, text: "мало" }), store);
  expect(bad.status).toBe(400);
  const problems = (await bad.json()) as { issues: { field: string }[] };
  expect(problems.issues.map((issue) => issue.field)).toContain("text");
});

test("форма: официальное обращение требует идентификации", async () => {
  const store = createIntakeStore();
  const without = await handleRequest(json({ ...operational, stream: "official" }), store);
  expect(without.status).toBe(400);
  const withId = await handleRequest(
    json({ ...operational, stream: "official", identifiedBy: "ЕСИА:777" }),
    store,
  );
  expect(withId.status).toBe(201);
  const created = (await withId.json()) as { stream: string; dueAt: string };
  expect(created.stream).toBe("official");
  expect(created.dueAt).not.toBe("");
});

test("лимит частоты: шестой запрос формы получает 429 с подсказкой", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  const post = (over: Record<string, unknown> = {}) =>
    handleRequest(json({ ...operational, captchaToken: "captcha-token-123", ...over }), store, outbox, audit, limiter);
  for (let attempt = 0; attempt < RATE_LIMITS.form.limit; attempt += 1) {
    const response = await post({ contact: "user" + attempt + "@example.ru" });
    expect(response.status).toBe(201);
  }
  const denied = await post({ contact: "user-extra@example.ru" });
  expect(denied.status).toBe(429);
  const body = (await denied.json()) as { error: string; retryAfterMs: number };
  expect(body.retryAfterMs).toBeGreaterThan(0);
  expect(body.error.toLowerCase()).toContain("слишком часто");
});

test("капча: после порога попыток форма требует токен", async () => {
  const store = createIntakeStore();
  const outbox = createOutbox();
  const audit = createAuditLog();
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  for (let attempt = 0; attempt < CAPTCHA_AFTER; attempt += 1) {
    await handleRequest(json({ ...operational, contact: "cap" + attempt + "@example.ru" }), store, outbox, audit, limiter);
  }
  const without = await handleRequest(json({ ...operational, contact: "cap-new@example.ru" }), store, outbox, audit, limiter);
  expect(without.status).toBe(400);
  expect(((await without.json()) as { error: string }).error).toContain("капча");
  const withToken = await handleRequest(
    json({ ...operational, contact: "cap-new@example.ru", captchaToken: "captcha-token-123" }),
    store,
    outbox,
    audit,
    limiter,
  );
  expect(withToken.status).toBe(201);
});
