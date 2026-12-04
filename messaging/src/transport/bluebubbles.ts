import type { Express } from "express";
import { getConfig } from "../config";
import { normalizePhone } from "../util/phone";
import { sameSecret } from "../util/secret";
import { settleWithin } from "../util/settle";
import { claimOnce } from "../state/store";
import { rememberWebhookKey, sendText, trackWebhookJob, WEBHOOK_MAX_WAIT_MS } from "./sendblue";

/**
 * Incoming iMessages from a BlueBubbles Server webhook. Register
 * `https://<domain>/bot/webhooks/bluebubbles?secret=<WEBHOOK_SECRET>` in the
 * BlueBubbles Server app with the "New Messages" event. Replies go out through
 * sendText, which uses BlueBubbles when MESSAGING_PROVIDER=bluebubbles.
 */

/** Chat style the server uses for group chats (1:1 chats are 45). */
const GROUP_CHAT_STYLE = 43;

export interface BlueBubblesInbound {
  type?: string;
  data?: {
    guid?: string;
    text?: string | null;
    isFromMe?: boolean;
    itemType?: number;
    associatedMessageGuid?: string | null;
    handle?: { address?: string } | null;
    chats?: Array<{ guid?: string; style?: number }>;
  };
}

type MessageHandler = (phone: string, text: string) => Promise<string[]>;

export function mountBlueBubbles(app: Express, handle: MessageHandler, options: { maxWaitMs?: number } = {}): void {
  const maxWaitMs = options.maxWaitMs ?? WEBHOOK_MAX_WAIT_MS;
  app.post("/webhooks/bluebubbles", async (req, res) => {
    const secret = typeof req.query.secret === "string" ? req.query.secret : "";
    if (!sameSecret(secret, getConfig().WEBHOOK_SECRET)) {
      res.status(401).json({ error: "bad secret" });
      return;
    }
    const body = (req.body ?? {}) as BlueBubblesInbound;
    const job = processBlueBubblesPayload(body, handle).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "webhook failed";
      console.error(`bluebubbles webhook failed: ${message}`);
    });
    trackWebhookJob(job);
    await settleWithin(job, maxWaitMs);
    res.status(200).json({ ok: true });
  });
}

export async function processBlueBubblesPayload(body: BlueBubblesInbound, handle: MessageHandler): Promise<void> {
  if (body.type !== "new-message") return;
  const data = body.data;
  if (!data || data.isFromMe) return;
  // Tapbacks and system items (renames, people joining) are not texts to answer.
  if (data.associatedMessageGuid || (data.itemType ?? 0) !== 0) return;
  if ((data.chats ?? []).some((chat) => chat.style === GROUP_CHAT_STYLE || (chat.guid ?? "").includes(";+;"))) return;
  const text = data.text ?? "";
  if (!text.trim()) return;
  const address = data.handle?.address ?? "";
  if (!address) return;
  let from: string;
  try {
    from = normalizePhone(address);
  } catch {
    // iMessage from an email address: NEPO identifies people by phone, so there is no one to look up.
    console.log("bluebubbles: ignored a message from a non-phone address");
    return;
  }
  // Claimed once across every instance, so a retried delivery is handled once wherever it lands.
  const key = data.guid ? `bluebubbles:${data.guid}` : `bluebubbles:${from}|${text}`;
  if (!rememberWebhookKey(key) || !(await claimOnce(key))) return;
  const replies = await handle(from, text);
  for (const reply of replies) {
    await sendText(from, reply);
  }
}
