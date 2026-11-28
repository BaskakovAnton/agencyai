/**
 * Защита формы и вложений: лимит частоты, капча после порога, правила файлов и статус проверки.
 * Здесь только чистые правила; внешние сервисы (капча, антивирус) подключаются на уровне API.
 */
export interface RateLimitRule {
  readonly windowMs: number;
  readonly limit: number;
}

export const RATE_LIMITS: Readonly<Record<"form" | "webhook", RateLimitRule>> = {
  form: { windowMs: 60_000, limit: 5 },
  webhook: { windowMs: 60_000, limit: 120 },
};

export interface RateLimiter {
  readonly rule: RateLimitRule;
  readonly hits: Map<string, number[]>;
}

export const createRateLimiter = (windowMs: number, limit: number): RateLimiter => ({
  rule: { windowMs, limit },
  hits: new Map(),
});

export interface RateDecision {
  readonly ok: boolean;
  readonly used: number;
  readonly remaining: number;
  readonly retryAfterMs: number;
}

/** Скользящее окно: считаем только попадания внутри окна, старые отбрасываем. */
export const allowRequest = (limiter: RateLimiter, key: string, now: number): RateDecision => {
  const from = now - limiter.rule.windowMs;
  const recent = (limiter.hits.get(key) ?? []).filter((at) => at > from);
  if (recent.length >= limiter.rule.limit) {
    limiter.hits.set(key, recent);
    const oldest = recent[0] ?? now;
    return { ok: false, used: recent.length, remaining: 0, retryAfterMs: Math.max(1, oldest + limiter.rule.windowMs - now) };
  }
  recent.push(now);
  limiter.hits.set(key, recent);
  return { ok: true, used: recent.length, remaining: limiter.rule.limit - recent.length, retryAfterMs: 0 };
};

export const CAPTCHA_AFTER = 3;

export const captchaRequired = (used: number): boolean => used >= CAPTCHA_AFTER;

/** Прототип: реальную проверку делает провайдер капчи, здесь принимаем непустой длинный токен. */
export const verifyCaptcha = (token: string): boolean => token.trim().length >= 8;

export const ATTACHMENT_LIMITS = {
  maxCount: 3,
  maxSizeBytes: 10 * 1024 * 1024,
  allowedMime: ["application/pdf", "image/jpeg", "image/png"],
} as const;

export interface AttachmentInput {
  readonly name: string;
  readonly mime: string;
  readonly size: number;
}

export type AttachmentCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export const checkAttachment = (input: AttachmentInput, alreadyAttached = 0): AttachmentCheck => {
  if (alreadyAttached >= ATTACHMENT_LIMITS.maxCount) {
    return { ok: false, reason: "Превышено количество вложений: не больше " + ATTACHMENT_LIMITS.maxCount + "." };
  }
  if (!(ATTACHMENT_LIMITS.allowedMime as readonly string[]).includes(input.mime)) {
    return { ok: false, reason: "Недопустимый тип файла: " + input.mime + "." };
  }
  if (input.size <= 0) return { ok: false, reason: "Пустой файл." };
  if (input.size > ATTACHMENT_LIMITS.maxSizeBytes) {
    return { ok: false, reason: "Превышен размер файла: не больше " + ATTACHMENT_LIMITS.maxSizeBytes / 1024 / 1024 + " МБ." };
  }
  return { ok: true };
};

export type ScanStatus = "pending" | "clean" | "infected" | "failed";

export interface ScanRecord extends AttachmentInput {
  readonly id: string;
  status: ScanStatus;
}

let scanCounter = 0;

export const createScanRecord = (input: AttachmentInput): ScanRecord => {
  scanCounter += 1;
  return { id: "att-" + scanCounter, name: input.name, mime: input.mime, size: input.size, status: "pending" };
};

export const markScan = (record: ScanRecord, status: ScanStatus): ScanRecord => {
  record.status = status;
  return record;
};

/** Файл выдаётся сотруднику только после чистого вердикта проверки. */
export const canExposeAttachment = (record: ScanRecord): boolean => record.status === "clean";
