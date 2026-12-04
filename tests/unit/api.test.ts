import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { resetRateLimits } from "@/lib/rateLimit";
import type { Db } from "@/server/db/client";
import { friendships, people, users } from "@/server/db/schema";
import { seed } from "@/server/tasks/seed";
import { createTestDb } from "../helpers/db";

/** The session cookie is replaced by this holder; everything else is the real route code. */
const session = vi.hoisted(() => ({
  current: {} as { userId?: string; netid?: string; via?: string },
}));
vi.mock("@/server/auth/session", () => ({
  SESSION_COOKIE: "nepo_session",
  getSession: async () => ({
    get userId() {
      return session.current.userId;
    },
    set userId(v: string | undefined) {
      session.current.userId = v;
    },
    get netid() {
      return session.current.netid;
    },
    set netid(v: string | undefined) {
      session.current.netid = v;
    },
    get via() {
      return session.current.via;
    },
    set via(v: string | undefined) {
      session.current.via = v;
    },
    save: async () => {},
    destroy: () => {
      session.current = {};
    },
  }),
}));

import * as adminJobs from "@/app/api/admin/jobs/route";
import * as demoLogin from "@/app/api/auth/demo-login/route";
import * as devLogin from "@/app/api/auth/dev-login/route";
import * as directorySearch from "@/app/api/directory/search/route";
import * as friendAccept from "@/app/api/friends/[id]/accept/route";
import * as friendsRoute from "@/app/api/friends/route";
import * as devTask from "@/app/api/internal/dev/task/route";
import * as tick from "@/app/api/internal/jobs/tick/route";
import * as introRespond from "@/app/api/intros/[id]/respond/route";
import * as introRoute from "@/app/api/intros/[id]/route";
import * as introDraft from "@/app/api/intros/draft/route";
import * as introsRoute from "@/app/api/intros/route";
import * as meRoute from "@/app/api/me/route";
import * as pathsRoute from "@/app/api/paths/route";
import * as graph from "@/app/api/public/graph/[share_token]/route";
import * as share from "@/app/api/paths/[searchId]/share/route";

let db: Db;
let close: () => Promise<void>;

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function call(handler: Handler, opts: { method?: string; url?: string; body?: unknown; headers?: Record<string, string>; params?: Record<string, string> } = {}) {
  const method = opts.method ?? (opts.body === undefined ? "GET" : "POST");
  const req = new Request(opts.url ?? "http://localhost:3000/api/test", {
    method,
    headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...opts.headers },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, body: (await res.json().catch(() => null)) as any, headers: res.headers };
}

async function signInAs(netid: string | null) {
  if (!netid) {
    session.current = {};
    return;
  }
  const [user] = await db.select().from(users).where(eq(users.netid, netid));
  session.current = { userId: user.id, netid };
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await seed(db);
});
afterAll(() => close());
beforeEach(async () => {
  await resetRateLimits(db);
  session.current = {};
});

describe("conventions (section 9.1)", () => {
  test("App API without a session → 401 unauthenticated in the standard error shape", async () => {
    const res = await call(meRoute.GET as Handler);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: "unauthenticated", message: expect.any(String) } });
    expect((await call(directorySearch.GET as Handler, { url: "http://localhost:3000/api/directory/search?q=jordan" })).status).toBe(401);
  });

  test("a body that fails validation → 400 invalid_request with the zod issues", async () => {
    await signInAs("demo_maya");
    const res = await call(pathsRoute.POST as Handler, { body: { club_id: "not-a-uuid" } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
    expect(res.body.error.issues[0].path).toEqual(["club_id"]);
    const notJson = await (pathsRoute.POST as Handler)(
      new Request("http://localhost:3000/x", { method: "POST", body: "{nope" }),
      { params: Promise.resolve({}) },
    );
    expect(notJson.status).toBe(400);
  });

  test("admin routes need a NetID in ADMIN_NETIDS; internal routes need the cron secret", async () => {
    await signInAs("demo_maya");
    expect((await call(adminJobs.GET as Handler)).status).toBe(403);
    process.env.ADMIN_NETIDS = "demo_maya";
    expect((await call(adminJobs.GET as Handler)).status).toBe(200);
    process.env.ADMIN_NETIDS = "admin1";

    expect((await call(tick.POST as Handler, { method: "POST" })).status).toBe(401);
    expect((await call(tick.POST as Handler, { method: "POST", headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    const ok = await call(tick.POST as Handler, { method: "POST", headers: { authorization: "Bearer test-cron-secret" } });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ran: expect.any(Number) });
  });

  test("demo sign-in: off without a code, needs the right code, and only ever signs in a seeded demo account", async () => {
    const attempt = (b: Record<string, string>) => call(demoLogin.POST as Handler, { body: b });
    expect((await attempt({ netid: "demo_maya", code: "whatever" })).body.error.code).toBe("demo_login_disabled");

    vi.stubEnv("DEMO_LOGIN_CODE", "show-me-nepo");
    // Also in production, where dev login is always refused.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://nepo.example.com");
    vi.stubEnv("CRON_SECRET", "a-long-random-cron-secret");
    try {
      expect((await attempt({ netid: "demo_maya", code: "wrong-code" })).status).toBe(403);
      expect(session.current.userId).toBeUndefined();

      // A real (non-demo) person cannot be reached with the code, whether or not they have an account.
      await db.insert(people).values({ netid: "real1", firstName: "Rea", lastName: "Person" }).onConflictDoNothing();
      await db.insert(users).values({ netid: "real1" }).onConflictDoNothing();
      for (const netid of ["real1", "nobody99", "admin1"]) {
        expect((await attempt({ netid, code: "show-me-nepo" })).status).toBe(403);
      }
      expect(session.current.userId).toBeUndefined();

      const ok = await attempt({ netid: "demo_maya", code: "show-me-nepo", next: "/clubs" });
      expect([ok.status, ok.body.redirect]).toEqual([200, "/clubs"]);
      expect(session.current.netid).toBe("demo_maya");
      expect((await call(devLogin.POST as Handler, { body: { netid: "demo_maya" } })).status).toBe(403);

      // Guesses are capped.
      session.current = {};
      const statuses = [];
      for (let i = 0; i < 9; i++) statuses.push((await attempt({ netid: "demo_maya", code: `guess-${i}` })).status);
      expect(statuses.at(-1)).toBe(429);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("the dev task endpoint and dev login are refused in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const task = await call(devTask.POST as Handler, { body: { task: "seed" }, headers: { authorization: "Bearer test-cron-secret" } });
      expect(task.status).toBe(403);
      const login = await call(devLogin.POST as Handler, { body: { netid: "demo_maya" } });
      expect(login.status).toBe(403);
      expect(login.body.error.code).toBe("dev_login_disabled");
      expect(session.current.userId).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("finding a path and drafting the ask", () => {
  test("find paths → draft → create → mark sent → the connector answers → the requester sees it", async () => {
    await signInAs("demo_maya");
    const paths = (await call(pathsRoute.POST as Handler, { body: { club_text: "YSIG" } })).body;
    expect(paths.club).toMatchObject({ slug: "ysig", short_name: "YSIG", category: "finance" });
    expect(paths.results.map((r: { connector: { netid: string } }) => r.connector.netid)).toEqual(["demo_jordan", "demo_priya"]);
    expect(paths.results[0]).toMatchObject({
      rank: 1,
      score: 0.93,
      hops: 1,
      connector_tie: "friend",
      link: { type: "member", role: "member", title: "Analyst", status: "verified", evidence_url: expect.stringMatching(/^https:/) },
      target: null,
    });
    expect(paths.results[1]).toMatchObject({
      hops: 2,
      link: { type: "knows_member", via: "friend" },
      target: { person: { netid: "demo_sam", is_user: false }, role: "board", title: "President", status: "verified" },
    });
    expect(paths.empty_reason).toBeNull();
    expect(typeof paths.pending_research).toBe("boolean");

    const draft = await call(introDraft.POST as Handler, { body: { search_id: paths.search_id, connector_netid: "demo_jordan" } });
    expect(draft.body.message).toMatch(/Jordan/);
    expect(draft.body.message).toMatch(/YSIG/);

    const created = await call(introsRoute.POST as Handler, {
      body: { search_id: paths.search_id, connector_netid: "demo_jordan", message: draft.body.message },
    });
    expect(created.body.intro).toMatchObject({
      status: "drafted",
      channel: "app",
      response_url: expect.stringMatching(/^http:\/\/localhost:3000\/i\/[\w-]+$/),
    });
    const id = created.body.intro.id;

    const sent = await call(introRoute.PATCH as Handler, { method: "PATCH", body: { action: "mark_sent" }, params: { id } });
    expect(sent.body.intro.status).toBe("sent");
    // Someone who is neither the requester nor the connector cannot touch it.
    await signInAs("demo_priya");
    const other = await call(introRoute.PATCH as Handler, { method: "PATCH", body: { action: "cancel" }, params: { id } });
    expect(other.status).toBe(404);

    await signInAs("demo_jordan");
    const accepted = await call(introRespond.POST as Handler, { body: { decision: "accept" }, params: { id } });
    expect(accepted.body.intro.status).toBe("accepted");

    await signInAs("demo_maya");
    const list = await call(introsRoute.GET as Handler, { url: "http://localhost:3000/api/intros?box=outgoing" });
    expect(list.body.intros[0]).toMatchObject({ id, status: "accepted", connector: { first_name: "Jordan" } });
  });

  test("someone already in the club gets no paths and is told why", async () => {
    await signInAs("demo_jordan");
    const res = await call(pathsRoute.POST as Handler, { body: { club_text: "YSIG" } });
    expect(res.body).toMatchObject({ results: [], empty_reason: "already_member", pending_research: false });
  });
});

describe("App API flows", () => {
  test("dev login signs in a NetID from the (mocked) Yale directory and fills the profile", async () => {
    const res = await call(devLogin.POST as Handler, { body: { netid: "BO107", next: "//evil.example" } });
    expect(res.body).toEqual({ ok: true, redirect: "/onboarding" });
    const me = await call(meRoute.GET as Handler);
    expect(me.body).toMatchObject({
      user: { netid: "bo107", name: "Bea Okafor", college: "Pierson", year: 2028, is_user: true },
      onboarding_done: false,
      needs_name: false,
    });
    // The retired text bot's fields are gone from the profile.
    expect(Object.keys(me.body)).not.toEqual(expect.arrayContaining(["phone"]));
    expect(me.body).not.toHaveProperty("bot_phone");
    const [person] = await db.select().from(people).where(eq(people.netid, "bo107"));
    expect(person.directorySource).toBe("yalies");
  });

  test("someone missing from the directory can still sign in and is asked for their name", async () => {
    await call(devLogin.POST as Handler, { body: { netid: "zz999" } });
    expect((await call(meRoute.GET as Handler)).body.needs_name).toBe(true);
    await call(meRoute.PATCH as Handler, { method: "PATCH", body: { first_name: "Zed", last_name: "Zimmer" } });
    expect((await call(meRoute.GET as Handler)).body.user.name).toBe("Zed Zimmer");
  });

  test("directory search finds people locally and through Yalies, with friendship state", async () => {
    await signInAs("demo_maya");
    const res = await call(directorySearch.GET as Handler, { url: "http://localhost:3000/api/directory/search?q=jordan" });
    expect(res.body.results[0]).toEqual({ person: expect.objectContaining({ netid: "demo_jordan" }), friendship: "accepted" });
    const remote = await call(directorySearch.GET as Handler, { url: "http://localhost:3000/api/directory/search?q=fatima" });
    expect(remote.body.results[0].person).toMatchObject({ name: "Fatima Aziz", is_user: false });
    expect(remote.body.results[0].friendship).toBe("none");
  });

  test("directory search is rate limited to 30 per minute per user", async () => {
    await signInAs("demo_maya");
    let last = 200;
    for (let i = 0; i < 31; i++) {
      last = (await call(directorySearch.GET as Handler, { url: "http://localhost:3000/api/directory/search?q=jo" })).status;
    }
    expect(last).toBe(429);
  });

  test("friend request: add, the other side accepts; a reverse add accepts too; removed can be re-added", async () => {
    await call(devLogin.POST as Handler, { body: { netid: "ar100" } });
    const add = await call(friendsRoute.POST as Handler, { body: { netid: "bo107" } });
    expect(add.body).toMatchObject({ status: "pending", invite_url: null, person: { netid: "bo107", is_user: true } });
    expect((await call(friendsRoute.POST as Handler, { body: { netid: "ar100" } })).body.error.code).toBe("cannot_friend_self");
    // The requester cannot accept their own request.
    expect((await call(friendAccept.POST as Handler, { method: "POST", params: { id: add.body.friendship_id } })).status).toBe(404);

    await signInAs("bo107");
    const incoming = (await call(friendsRoute.GET as Handler)).body.incoming;
    expect(incoming.map((f: { netid: string }) => f.netid)).toEqual(["ar100"]);
    const accepted = await call(friendAccept.POST as Handler, { method: "POST", params: { id: add.body.friendship_id } });
    expect(accepted.body.status).toBe("accepted");
    expect((await call(friendsRoute.POST as Handler, { body: { netid: "ar100" } })).body.error.code).toBe("already_friends");

    // One row per pair, whatever happens.
    await db.update(friendships).set({ status: "removed" }).where(eq(friendships.id, add.body.friendship_id));
    const again = await call(friendsRoute.POST as Handler, { body: { netid: "ar100" } });
    expect(again.body).toMatchObject({ friendship_id: add.body.friendship_id, status: "pending" });
    await signInAs("ar100");
    const reverse = await call(friendsRoute.POST as Handler, { body: { netid: "bo107" } });
    expect(reverse.body.status).toBe("accepted");
  });

  test("adding a non-user returns an invite link for the user to send and queues research", async () => {
    await signInAs("ar100");
    const res = await call(friendsRoute.POST as Handler, { body: { netid: "cm114" } });
    expect(res.body).toMatchObject({ status: "pending", invite_url: "http://localhost:3000/login?ref=ar100", person: { is_user: false } });
    const { jobs } = await import("@/server/db/schema");
    const [job] = await db.select().from(jobs).where(eq(jobs.dedupeKey, "research_person:cm114"));
    expect(job.type).toBe("research_person");
  });

  test("path search by text, share token, and the public graph with CORS for the website origin only", async () => {
    await signInAs("demo_maya");
    const unknown = await call(pathsRoute.POST as Handler, { body: { club_text: "zzzz qqqq" } });
    expect([unknown.status, unknown.body.error.code]).toEqual([404, "club_not_found"]);
    const search = await call(pathsRoute.POST as Handler, { body: { club_text: "the dramat" } });
    expect(search.body.club.slug).toBe("the-dramat");

    const shared = await call(share.POST as Handler, { method: "POST", params: { searchId: search.body.search_id } });
    expect(shared.body.share_token).toMatch(/^[\w-]{20,}$/);

    session.current = {}; // the graph endpoint needs no session, only the token
    process.env.WEBSITE_ORIGIN = "https://nepo.example";
    try {
      const allowed = await call(graph.GET as Handler, { params: { share_token: shared.body.share_token }, headers: { origin: "https://nepo.example" } });
      expect(allowed.status).toBe(200);
      expect(allowed.headers.get("access-control-allow-origin")).toBe("https://nepo.example");
      expect(allowed.body.nodes[0]).toEqual({ id: "club", label: "the Dramat", kind: "club" });
      const elsewhere = await call(graph.GET as Handler, { params: { share_token: shared.body.share_token }, headers: { origin: "https://evil.example" } });
      expect(elsewhere.headers.get("access-control-allow-origin")).toBeNull();
      const bad = await call(graph.GET as Handler, { params: { share_token: "nope" } });
      expect(bad.status).toBe(404);
    } finally {
      delete process.env.WEBSITE_ORIGIN;
    }
  });
});
