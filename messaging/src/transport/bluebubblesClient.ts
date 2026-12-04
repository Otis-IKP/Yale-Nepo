import { randomUUID } from "node:crypto";
import { getConfig } from "../config";

/**
 * Sends a text through a BlueBubbles Server: a Mac signed into iMessage that
 * exposes a REST API. Field names follow the server's own validators
 * (bluebubbles-server, api/v1 message and chat validators).
 */

/** AppleScript sends can be slow; give up well inside the webhook's 25 second budget. */
const REQUEST_TIMEOUT_MS = 15_000;

export class BlueBubblesHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Sends to an existing 1:1 chat first. The server resolves the `any;-;` prefix to
 * the stored chat (iMessage or SMS). If that chat does not exist yet, for example
 * a connector who has never texted the NEPO number, the send fails with an HTTP
 * error and a new chat is started instead. A timeout or network error is not
 * retried this way, because the first text may already have gone out.
 */
export async function sendViaBlueBubbles(to: string, content: string): Promise<void> {
  const config = getConfig();
  try {
    await call("/api/v1/message/text", {
      chatGuid: `any;-;${to}`,
      tempGuid: randomUUID(),
      message: content,
      method: config.BLUEBUBBLES_METHOD,
    });
  } catch (error) {
    if (!(error instanceof BlueBubblesHttpError) || error.status === 401 || error.status === 429) throw error;
    await call("/api/v1/chat/new", {
      addresses: [to],
      message: content,
      service: "iMessage",
      method: config.BLUEBUBBLES_METHOD,
      tempGuid: randomUUID(),
    });
  }
}

async function call(path: string, body: Record<string, unknown>): Promise<void> {
  const config = getConfig();
  const url = new URL(`${config.BLUEBUBBLES_URL}${path}`);
  url.searchParams.set("password", config.BLUEBUBBLES_PASSWORD);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    // The URL carries the password, so only the error's name is logged.
    const name = error instanceof Error ? error.name : "error";
    throw new Error(`bluebubbles network error (${name})`);
  }
  if (!response.ok) {
    // Status only: the response body can repeat the number or the message.
    throw new BlueBubblesHttpError(response.status, `bluebubbles returned ${response.status} for ${path}`);
  }
}
