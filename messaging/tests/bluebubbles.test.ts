import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { loadConfig } from "../src/config";
import { MockBackend } from "../src/backend/MockBackend";
import { setClaudeClientForTests } from "../src/agent/handleMessage";
import { resetSessionsForTests } from "../src/agent/session";
import { resetSendblueForTests, sendText, setOutboundObserver, webhookDrained } from "../src/transport/sendblue";
import { claudeText, fakeClaude, loadTestConfig, TEST_ENV } from "./helpers";

function newMessage(overrides: Record<string, unknown> = {}) {
  return {
    type: "new-message",
    data: {
      guid: "msg-guid-1",
      text: "hi",
      isFromMe: false,
      itemType: 0,
      associatedMessageGuid: null,
      handle: { address: "+15550000001" },
      chats: [{ guid: "iMessage;-;+15550000001", style: 45 }],
      ...overrides,
    },
  };
}

describe("bluebubbles webhook", () => {
  let server: Server;
  let port = 0;
  let sent: Array<{ to: string; content: string }> = [];

  beforeEach(async () => {
    loadTestConfig();
    resetSessionsForTests();
    resetSendblueForTests();
    sent = [];
    setOutboundObserver((to, content) => {
      sent.push({ to, content });
    });
    setClaudeClientForTests(fakeClaude(() => claudeText("Hey Jordan")).client);
    const app = createApp({ backend: new MockBackend() });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    setClaudeClientForTests(null);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  function post(secret: string, body: unknown) {
    return fetch(`http://127.0.0.1:${port}/webhooks/bluebubbles?secret=${secret}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("replies to a new 1:1 message, once per message guid", async () => {
    const first = await post("test-secret", newMessage());
    const second = await post("test-secret", newMessage());
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    await webhookDrained();
    expect(sent).toEqual([{ to: "+15550000001", content: "Hey Jordan" }]);
  });

  it("returns 401 for a wrong secret", async () => {
    const response = await post("nope", newMessage());
    expect(response.status).toBe(401);
    await webhookDrained();
    expect(sent).toEqual([]);
  });

  it("ignores its own messages, group chats, tapbacks, other events and email senders", async () => {
    await post("test-secret", newMessage({ guid: "a", isFromMe: true }));
    await post("test-secret", newMessage({ guid: "b", chats: [{ guid: "iMessage;+;chat123", style: 43 }] }));
    await post("test-secret", newMessage({ guid: "c", associatedMessageGuid: "p:0/msg-guid-1" }));
    await post("test-secret", newMessage({ guid: "d", handle: { address: "someone@example.com" } }));
    await post("test-secret", { ...newMessage({ guid: "e" }), type: "updated-message" });
    await post("test-secret", newMessage({ guid: "f", text: "   " }));
    await webhookDrained();
    expect(sent).toEqual([]);
  });
});

describe("bluebubbles sending", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    loadConfig({
      ...TEST_ENV,
      DRY_RUN: "false",
      BACKEND_MODE: "mock",
      ALLOW_MOCK_LIVE_SENDS: "true",
      MESSAGING_PROVIDER: "bluebubbles",
      BLUEBUBBLES_URL: "https://bb.example.com/",
      BLUEBUBBLES_PASSWORD: "pw",
    });
    resetSendblueForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    globalThis.fetch = realFetch;
  });

  it("sends to the existing chat with the password and a tempGuid", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response(JSON.stringify({ status: 200 }), { status: 200 });
    });
    await sendText("+15550000001", "hello");
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect(url.origin + url.pathname).toBe("https://bb.example.com/api/v1/message/text");
    expect(url.searchParams.get("password")).toBe("pw");
    expect(calls[0]!.body).toMatchObject({ chatGuid: "any;-;+15550000001", message: "hello", method: "apple-script" });
    expect(typeof calls[0]!.body.tempGuid).toBe("string");
  });

  it("starts a new chat when there is no chat with that number yet", async () => {
    const paths: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      if (path === "/api/v1/message/text") return new Response("{}", { status: 500 });
      expect(JSON.parse(String(init?.body))).toMatchObject({ addresses: ["+15550000002"], message: "intro?", service: "iMessage" });
      return new Response("{}", { status: 200 });
    });
    await sendText("+15550000002", "intro?");
    expect(paths).toEqual(["/api/v1/message/text", "/api/v1/chat/new"]);
  });

  it("does not try a second send after a network error, which may have delivered", async () => {
    let count = 0;
    vi.stubGlobal("fetch", async () => {
      count += 1;
      throw new TypeError("fetch failed");
    });
    await expect(sendText("+15550000001", "hello")).rejects.toThrow("bluebubbles network error");
    expect(count).toBe(1);
  });

  it("requires the BlueBubbles URL and password for live sends", () => {
    expect(() =>
      loadConfig({ ...TEST_ENV, DRY_RUN: "false", ALLOW_MOCK_LIVE_SENDS: "true", MESSAGING_PROVIDER: "bluebubbles" }),
    ).toThrow(/BLUEBUBBLES_URL[\s\S]*BLUEBUBBLES_PASSWORD/);
  });
});
