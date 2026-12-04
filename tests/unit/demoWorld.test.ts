import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { resetRateLimits } from "@/lib/rateLimit";
import { purgeOldDemoVisits, startDemoVisit } from "@/server/auth/demo";
import { resolveClub } from "@/server/clubs/resolve";
import { listClubMembers, listClubs } from "@/server/clubs/service";
import type { Db } from "@/server/db/client";
import { clubs, friendships, jobs, people, users } from "@/server/db/schema";
import { addFriend } from "@/server/friends/service";
import { draftIntro } from "@/server/intros/service";
import { submitLinkedinUrl } from "@/server/linkedin/service";
import { createSelfReport } from "@/server/memberships/service";
import { searchPaths } from "@/server/paths/service";
import { searchDirectory } from "@/server/people/service";
import { viewerOf } from "@/server/privacy/visibility";
import { seedDemoWorld } from "@/server/tasks/demoWorld";
import { createTestDb } from "../helpers/db";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
  // A real student and a real club member, to prove the two worlds never mix.
  await db.insert(people).values([
    { netid: "real1", firstName: "Real", lastName: "Person" },
    { netid: "real2", firstName: "Maya", lastName: "Realperson" },
  ]);
  await seedDemoWorld(db, { students: 400 });
}, 120_000);
afterAll(() => close());
afterEach(() => {
  delete process.env.DEMO_PUBLIC;
});

describe("the public demo", () => {
  test("the world gives every club a crowd, and building it again gives the same world", async () => {
    const world = await db.select().from(people).where(eq(people.directorySource, "demo_world"));
    expect(world).toHaveLength(400);
    expect(world.every((p) => p.isDemo && p.netid.startsWith("demo_s"))).toBe(true);
    const names = world.map((p) => `${p.firstName} ${p.lastName}`).sort();
    const stats = await seedDemoWorld(db, { students: 400 });
    expect(stats.students).toBe(400);
    expect(stats.club_memberships).toBeGreaterThan(400);
    expect(stats.friendships).toBeGreaterThan(2000);
    const again = await db.select().from(people).where(eq(people.directorySource, "demo_world"));
    expect(again.map((p) => `${p.firstName} ${p.lastName}`).sort()).toEqual(names);
    // The scripted students survive a rebuild (their NetIDs also start "demo_s").
    expect(await db.select().from(people).where(eq(people.netid, "demo_sam"))).toHaveLength(1);

    const demo = { netid: "demo_maya", isDemo: true };
    const real = { netid: "real1", isDemo: false };
    const asDemo = await listClubs(db, demo);
    expect(asDemo.filter((c) => c.member_count >= 5).length).toBeGreaterThan(150);
    expect((await listClubs(db, real)).every((c) => c.member_count === 0)).toBe(true);
  });

  test("it is off unless DEMO_PUBLIC is set", async () => {
    await expect(startDemoVisit(db, "1.2.3.4")).rejects.toMatchObject({ code: "demo_login_disabled" });
  });

  test("a visitor is a private copy of Maya who sees only made-up students", async () => {
    process.env.DEMO_PUBLIC = "1";
    const a = await startDemoVisit(db, "1.2.3.4");
    const b = await startDemoVisit(db, "5.6.7.8");
    expect(a.person).toMatchObject({ firstName: "Maya", lastName: "Chen", isDemo: true, directorySource: "demo_visitor" });
    expect(a.user.onboardingDoneAt).not.toBeNull();
    expect(a.person.netid).not.toBe(b.person.netid);
    const viewer = viewerOf(a.person);
    expect(viewer.demoOnly).toBe(true);

    // Maya's friends came with her.
    const mine = await db.select().from(friendships).where(eq(friendships.requesterNetid, a.person.netid));
    expect(mine.filter((f) => f.status === "accepted").length).toBeGreaterThan(20);

    // Maya's scripted friend Jordan is still a way into YSIG, among the paths the crowd adds.
    const ysig = (await resolveClub(db, "ysig")).club!;
    const search = await searchPaths(db, { requesterNetid: a.person.netid, clubId: ysig.id, channel: "app", limit: 10 });
    expect(search.results[0].hops).toBe(1);
    expect(search.results.map((r) => r.connector.netid)).toContain("demo_jordan");
    expect(search.pending_research).toBe(false);
    const { message } = await draftIntro(db, { requesterNetid: a.person.netid, searchId: search.search_id, connectorNetid: "demo_jordan" });
    expect(message).toMatch(/Jordan/);

    // No real person, and no other visitor, in search, club pages or friend adds.
    const found = await searchDirectory(db, viewer, "maya");
    expect(found.length).toBeGreaterThan(0);
    expect(found.some((p) => p.netid === "real2" || p.netid === b.person.netid)).toBe(false);
    expect((await searchDirectory(db, viewer, "real person")).some((p) => p.netid === "real1")).toBe(false);
    const members = await listClubMembers(db, viewer, ysig.id);
    expect(members.length).toBeGreaterThan(3);
    expect(members.every((m) => m.person.netid.startsWith("demo_"))).toBe(true);
    await expect(addFriend(db, viewer, "real1")).rejects.toMatchObject({ code: "person_not_found" });
    await expect(addFriend(db, viewer, b.person.netid)).rejects.toMatchObject({ code: "person_not_found" });
    // A real viewer never sees a visitor either.
    expect((await searchDirectory(db, { netid: "real1", isDemo: false }, "maya chen")).some((p) => p.netid.startsWith("demo_"))).toBe(false);
  });

  test("a visitor cannot add clubs to NEPO, import LinkedIn or set research going", async () => {
    process.env.DEMO_PUBLIC = "1";
    await resetRateLimits(db);
    const { user, person } = await startDemoVisit(db, "9.9.9.9");
    await expect(createSelfReport(db, person.netid, { clubName: "A Club Nobody Has Heard Of" })).rejects.toMatchObject({ code: "club_not_found" });
    expect(await db.select().from(clubs).where(eq(clubs.status, "unreviewed"))).toHaveLength(0);
    const added = await createSelfReport(db, person.netid, { clubName: "Yale Daily News" });
    expect(added.status).toBe("claimed");
    await expect(submitLinkedinUrl(db, user, "https://www.linkedin.com/in/someone")).rejects.toMatchObject({ code: "forbidden" });
    const dramat = (await resolveClub(db, "the dramat")).club!;
    await searchPaths(db, { requesterNetid: person.netid, clubId: dramat.id, channel: "app" });
    expect(await db.select().from(jobs)).toHaveLength(0);
  });

  test("visitors are removed after a day, with what they did", async () => {
    const before = await db.select().from(people).where(eq(people.directorySource, "demo_visitor"));
    expect(before.length).toBeGreaterThanOrEqual(3);
    expect(await purgeOldDemoVisits(db)).toEqual({ removed: 0 });
    const { removed } = await purgeOldDemoVisits(db, Date.now() + 25 * 60 * 60 * 1000);
    expect(removed).toBe(before.length);
    expect(await db.select().from(people).where(eq(people.directorySource, "demo_visitor"))).toHaveLength(0);
    expect(await db.select().from(users).innerJoin(people, eq(people.netid, users.netid)).where(and(eq(people.directorySource, "demo_visitor")))).toHaveLength(0);
    // The world and the scripted students are untouched.
    expect(await db.select().from(people).where(eq(people.netid, "demo_maya"))).toHaveLength(1);
  });
});
