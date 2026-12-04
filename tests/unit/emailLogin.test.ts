import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { resetRateLimits } from "@/lib/rateLimit";
import type { Db } from "@/server/db/client";
import { emailLoginCodes, people, users } from "@/server/db/schema";
import { outbox } from "@/server/auth/emailSend";
import { createTestDb } from "../helpers/db";

/** The session cookie is replaced by this holder; the routes and services are the real code. */
const session = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/server/auth/session", () => ({
  SESSION_COOKIE: "nepo_session",
  getSession: async () =>
    new Proxy(
      {},
      {
        get: (_t, key: string) =>
          key === "save" ? async () => {} : key === "destroy" ? () => (session.current = {}) : session.current[key],
        set: (_t, key: string, value) => {
          session.current[key] = value;
          return true;
        },
      },
    ),
}));

import * as start from "@/app/api/auth/email/start/route";
import * as verify from "@/app/api/auth/email/verify/route";
import * as netidRoute from "@/app/api/auth/email/netid/route";
import * as meRoute from "@/app/api/me/route";

let db: Db;
let close: () => Promise<void>;
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function post(handler: Handler, body: unknown) {
  const req = new Request("http://localhost:3000/api/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const res = await handler(req, { params: Promise.resolve({}) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, body: (await res.json()) as any };
}
const lastCode = () => outbox.at(-1)!.text.match(/\b(\d{6})\b/)![1];
// bo107 (Bea Okafor, bea.okafor@yale.edu) and ar100 (Alex Rivera) are in the mocked Yale directory.
const BEA = "bea.okafor@yale.edu";

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());
beforeEach(async () => {
  await resetRateLimits(db);
  session.current = {};
  outbox.length = 0;
});

describe("email sign-in", () => {
  test("only @yale.edu addresses get a code", async () => {
    for (const email of ["bea@gmail.com", "bea@aya.yale.edu", "bea@yale.edu.evil.com", "bea@notyale.edu", "not an email"]) {
      const res = await post(start.POST as Handler, { email });
      expect([res.status, res.body.error.code]).toEqual([400, "invalid_email"]);
    }
    expect(outbox).toHaveLength(0);
    expect((await post(start.POST as Handler, { email: " Bea.Okafor@Yale.edu " })).status).toBe(200);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe(BEA);
  });

  test("first sign-in: code, then the NetID must be the one the directory lists for that email", async () => {
    await post(start.POST as Handler, { email: BEA });
    // Neither the address nor the code is stored, only keyed hashes.
    const stored = JSON.stringify(await db.select().from(emailLoginCodes));
    expect(stored).not.toContain("bea.okafor");
    expect(stored).not.toContain(lastCode());

    const wrong = lastCode() === "000000" ? "000001" : "000000";
    expect((await post(verify.POST as Handler, { email: BEA, code: wrong })).body.error.code).toBe("invalid_code");
    const ok = await post(verify.POST as Handler, { email: BEA, code: lastCode() });
    expect(ok.body).toEqual({ ok: true, needs_netid: true });
    // A verified email alone opens nothing.
    expect(session.current.userId).toBeUndefined();
    expect((await (meRoute.GET as Handler)(new Request("http://localhost:3000/api/me"), { params: Promise.resolve({}) })).status).toBe(401);
    // The code works once.
    expect((await post(verify.POST as Handler, { email: BEA, code: lastCode() })).body.error.code).toBe("invalid_code");

    // Someone else's NetID, and one that does not exist, are both refused with the same answer.
    for (const netid of ["ar100", "zz999"]) {
      const res = await post(netidRoute.POST as Handler, { netid });
      expect([res.status, res.body.error.code]).toEqual([403, "identity_not_confirmed"]);
    }
    expect(await db.select().from(users)).toHaveLength(0);

    const done = await post(netidRoute.POST as Handler, { netid: "BO107" });
    expect(done.body).toEqual({ ok: true, redirect: "/onboarding" });
    expect(session.current).toMatchObject({ netid: "bo107", via: "email", pendingEmail: undefined });
    const [person] = await db.select().from(people).where(eq(people.netid, "bo107"));
    expect(person).toMatchObject({ firstName: "Bea", lastName: "Okafor", email: null });
    const [user] = await db.select().from(users).where(eq(users.netid, "bo107"));
    expect(user.emailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(user)).not.toContain("bea.okafor");
  });

  test("returning user: the code alone signs them in", async () => {
    await post(start.POST as Handler, { email: BEA });
    const res = await post(verify.POST as Handler, { email: BEA, code: lastCode(), next: "/clubs" });
    expect(res.body).toEqual({ ok: true, needs_netid: false, redirect: "/clubs" });
    expect(session.current).toMatchObject({ netid: "bo107", via: "email" });
  });

  test("a NetID already tied to another email cannot be taken over", async () => {
    await post(start.POST as Handler, { email: "alex.rivera@yale.edu" });
    await post(verify.POST as Handler, { email: "alex.rivera@yale.edu", code: lastCode() });
    const res = await post(netidRoute.POST as Handler, { netid: "bo107" });
    expect(res.body.error.code).toBe("identity_not_confirmed");
    expect(session.current.userId).toBeUndefined();
  });

  test("the NetID step needs a just-verified email, and codes are limited to five wrong tries and five sends", async () => {
    const cold = await post(netidRoute.POST as Handler, { netid: "bo107" });
    expect([cold.status, cold.body.error.code]).toEqual([401, "unauthenticated"]);

    await post(start.POST as Handler, { email: "carlos.mendez@yale.edu" });
    const code = lastCode();
    const wrong = code === "111111" ? "222222" : "111111";
    for (let i = 0; i < 5; i++) await post(verify.POST as Handler, { email: "carlos.mendez@yale.edu", code: wrong });
    // After five wrong tries even the right code is dead.
    expect((await post(verify.POST as Handler, { email: "carlos.mendez@yale.edu", code })).body.error.code).toBe("invalid_code");

    for (let i = 0; i < 4; i++) expect((await post(start.POST as Handler, { email: "carlos.mendez@yale.edu" })).status).toBe(200);
    expect((await post(start.POST as Handler, { email: "carlos.mendez@yale.edu" })).status).toBe(429);
  });
});
