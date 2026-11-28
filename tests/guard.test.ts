import { expect, test } from "bun:test";
import {
  ATTACHMENT_LIMITS,
  CAPTCHA_AFTER,
  allowRequest,
  canExposeAttachment,
  captchaRequired,
  checkAttachment,
  createRateLimiter,
  createScanRecord,
  markScan,
  RATE_LIMITS,
  verifyCaptcha,
} from "../src/core/guard.ts";

const now = 1_767_348_000_000;

test("лимит частоты: пропускает до предела, затем просит подождать", () => {
  const limiter = createRateLimiter(RATE_LIMITS.form.windowMs, RATE_LIMITS.form.limit);
  for (let attempt = 0; attempt < RATE_LIMITS.form.limit; attempt += 1) {
    const decision = allowRequest(limiter, "ip-1", now + attempt);
    expect(decision.ok).toBe(true);
  }
  const denied = allowRequest(limiter, "ip-1", now + 10);
  expect(denied.ok).toBe(false);
  expect(denied.retryAfterMs).toBeGreaterThan(0);
  // окно прошло — снова можно
  const later = allowRequest(limiter, "ip-1", now + RATE_LIMITS.form.windowMs + 1);
  expect(later.ok).toBe(true);
});

test("лимит частоты: ключи независимы", () => {
  const limiter = createRateLimiter(60_000, 2);
  allowRequest(limiter, "ip-1", now);
  allowRequest(limiter, "ip-1", now);
  expect(allowRequest(limiter, "ip-1", now).ok).toBe(false);
  expect(allowRequest(limiter, "ip-2", now).ok).toBe(true);
});

test("капча: требуется после порога попыток, проверка отвергает пустой токен", () => {
  expect(captchaRequired(CAPTCHA_AFTER - 1)).toBe(false);
  expect(captchaRequired(CAPTCHA_AFTER)).toBe(true);
  expect(verifyCaptcha("")).toBe(false);
  expect(verifyCaptcha("коротко")).toBe(false);
  expect(verifyCaptcha("captcha-token-123")).toBe(true);
});

test("вложения: тип, размер и количество проверяются по правилам", () => {
  expect(checkAttachment({ name: "акт.pdf", mime: "application/pdf", size: 1024 }).ok).toBe(true);
  expect(checkAttachment({ name: "фото.jpg", mime: "image/jpeg", size: 1024 }).ok).toBe(true);
  const badType = checkAttachment({ name: "скрипт.exe", mime: "application/x-msdownload", size: 1024 });
  expect(badType.ok).toBe(false);
  if (!badType.ok) expect(badType.reason.toLowerCase()).toContain("недопустимый тип");
  const tooBig = checkAttachment({ name: "видео.mp4", mime: "application/pdf", size: ATTACHMENT_LIMITS.maxSizeBytes + 1 });
  expect(tooBig.ok).toBe(false);
  if (!tooBig.ok) expect(tooBig.reason).toContain("размер");
  const tooMany = checkAttachment({ name: "акт.pdf", mime: "application/pdf", size: 1024 }, ATTACHMENT_LIMITS.maxCount);
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) expect(tooMany.reason).toContain("количество");
});

test("проверка вложений: до вердикта файл не выдаётся, заражённый не выдаётся никогда", () => {
  const record = createScanRecord({ name: "акт.pdf", mime: "application/pdf", size: 1024 });
  expect(record.status).toBe("pending");
  expect(canExposeAttachment(record)).toBe(false);
  markScan(record, "clean");
  expect(canExposeAttachment(record)).toBe(true);
  const infected = createScanRecord({ name: "счёт.pdf", mime: "application/pdf", size: 1024 });
  markScan(infected, "infected");
  expect(canExposeAttachment(infected)).toBe(false);
  const failed = createScanRecord({ name: "договор.pdf", mime: "application/pdf", size: 1024 });
  markScan(failed, "failed");
  expect(canExposeAttachment(failed)).toBe(false);
});
