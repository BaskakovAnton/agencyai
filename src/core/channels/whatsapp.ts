/**
 * WhatsApp Business Cloud API: подпись тела вебхука и правило 24-часового окна.
 * Подпись — HMAC-SHA256 от сырого тела с секретом приложения (X-Hub-Signature-256).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IntakeMessage } from "../intake.ts";

export const WHATSAPP_SIGNATURE_HEADER = "x-hub-signature-256";
export const WHATSAPP_WINDOW_HOURS = 24;

export const signWhatsAppBody = (rawBody: string, appSecret: string): string =>
  "sha256=" + createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");

export const verifyWhatsAppSignature = async (
  rawBody: string,
  header: string | null,
  appSecret: string,
): Promise<boolean> => {
  if (header === null || appSecret === "" || !header.startsWith("sha256=")) return false;
  const expected = signWhatsAppBody(rawBody, appSecret);
  const received = Buffer.from(header, "utf8");
  const computed = Buffer.from(expected, "utf8");
  if (received.length !== computed.length) return false;
  return timingSafeEqual(received, computed);
};

/** Можно ли отвечать свободным текстом: только внутри 24 часов после сообщения гражданина. */
export const replyMode = (lastInboundAt: string, now: string): "free" | "template" => {
  const inbound = Date.parse(lastInboundAt);
  const current = Date.parse(now);
  if (!Number.isFinite(inbound) || !Number.isFinite(current)) return "template";
  const hours = (current - inbound) / 3_600_000;
  return hours <= WHATSAPP_WINDOW_HOURS ? "free" : "template";
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export type WhatsAppParse =
  | { readonly ok: true; readonly message: IntakeMessage }
  | { readonly ok: false; readonly reason: string };

export const parseWhatsAppPayload = (payload: unknown, receivedAt: string): WhatsAppParse => {
  const root = asRecord(payload);
  const entry = (root?.entry as unknown[] | undefined)?.[0];
  const change = (asRecord(entry)?.changes as unknown[] | undefined)?.[0];
  const value = asRecord(asRecord(change)?.value);
  const message = (value?.messages as unknown[] | undefined)?.[0];
  const item = asRecord(message);
  const id = item?.id;
  const from = item?.from;
  const body = asRecord(item?.text)?.body;
  if (typeof id !== "string" || typeof from !== "string" || typeof body !== "string" || body.trim() === "") {
    return { ok: false, reason: "В полезной нагрузке нет сообщения с id, from и текстом." };
  }
  return {
    ok: true,
    message: { channel: "whatsapp", externalMessageId: id, authorExternalId: from, text: body, receivedAt },
  };
};
