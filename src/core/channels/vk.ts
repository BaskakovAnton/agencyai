/**
 * VK Callback API: подтверждение адреса, проверка секрета сообщества и разбор события.
 * Источник: dev.vk.com — Callback API (событие confirmation, поле secret).
 */
import type { IntakeMessage } from "../intake.ts";

export const VK_CONFIRMATION_TYPE = "confirmation";

export const verifyVkSecret = (value: unknown, expected: string): boolean => expected !== "" && value === expected;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export type VkEvent =
  | { readonly kind: "confirmation" }
  | { readonly kind: "message"; readonly message: IntakeMessage }
  | { readonly kind: "invalid"; readonly reason: string };

export const parseVkEvent = (payload: unknown, receivedAt: string): VkEvent => {
  const root = asRecord(payload);
  if (root === null) return { kind: "invalid", reason: "Ожидается объект события." };
  if (root.type === VK_CONFIRMATION_TYPE) return { kind: "confirmation" };
  const message = asRecord(asRecord(root.object)?.message);
  const text = typeof message?.text === "string" ? message.text : "";
  const id = message?.id;
  const fromId = message?.from_id;
  if (typeof id !== "number" || typeof fromId !== "number" || text.trim() === "") {
    return { kind: "invalid", reason: "Событие не содержит сообщения с id, from_id и текстом." };
  }
  return {
    kind: "message",
    message: {
      channel: "vk",
      externalMessageId: String(id),
      authorExternalId: String(fromId),
      text,
      receivedAt,
    },
  };
};

export const buildVkReply = (peerId: string, text: string): { readonly method: string; readonly body: string } => ({
  method: "messages.send",
  body: JSON.stringify({ peer_id: peerId, message: text, random_id: 0 }),
});
