import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { countUnreviewedClubs, listUnreviewedClubs, mergeClub, rejectClub, updateClub } from "@/server/admin/service";
import { isBlockedClubName } from "@/server/clubs/blocked";
import { resolveClub } from "@/server/clubs/resolve";
import { listClubs } from "@/server/clubs/service";
import type { Db } from "@/server/db/client";
import { clubs, memberships } from "@/server/db/schema";
import { createSelfReport } from "@/server/memberships/service";
import { seedClubs } from "@/server/tasks/seed";
import { createTestDb } from "../helpers/db";
import { makeUser } from "../helpers/factory";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await seedClubs(db);
  await makeUser(db, "ann1", { person: { firstName: "Ann", lastName: "Adder" } });
  await makeUser(db, "bob1", { person: { firstName: "Bob", lastName: "Browser" } });
  await makeUser(db, "cy1", { person: { firstName: "Cy", lastName: "Copier" } });
}, 60_000);
afterAll(() => close());

const names = async (netid: string, q: string) => (await listClubs(db, { netid, isDemo: false }, { q })).map((c) => c.name);

describe("clubs that students add", () => {
  test("a senior society can never be added", async () => {
    for (const name of ["Skull and Bones", "skull & bones", "The Scroll and Key Society", "Wolf's Head", "Manuscript", "Some Secret Society", "St. Elmo"]) {
      expect(isBlockedClubName(name), name).toBe(true);
      await expect(createSelfReport(db, "ann1", { clubName: name })).rejects.toMatchObject({ code: "club_not_allowed" });
    }
    for (const name of ["Yale Daily News", "Book Club", "Skull Collectors", "Elm City Chess"]) expect(isBlockedClubName(name), name).toBe(false);
    expect(await db.select().from(clubs).where(eq(clubs.status, "unreviewed"))).toHaveLength(0);
    // None is in the club list either.
    expect((await resolveClub(db, "Skull and Bones")).club).toBeNull();
  });

  test("a new club is listed only for the people in it until an admin approves it", async () => {
    const mine = await createSelfReport(db, "ann1", { clubName: "Elm City Kite Flyers" });
    expect(await names("ann1", "kite")).toEqual(["Elm City Kite Flyers"]);
    expect(await names("bob1", "kite")).toEqual([]);
    // Someone else who types the same name joins the same club, not a copy of it.
    const theirs = await createSelfReport(db, "cy1", { clubName: "elm city kite flyers" });
    expect(theirs.clubId).toBe(mine.clubId);

    expect(await countUnreviewedClubs(db)).toBe(1);
    const [waiting] = await listUnreviewedClubs(db);
    expect(waiting).toMatchObject({ name: "Elm City Kite Flyers", member_count: 2 });
    expect(waiting.added_by.map((m) => [m.netid, m.how]).sort()).toEqual([
      ["ann1", "typed it in"],
      ["cy1", "typed it in"],
    ]);

    await updateClub(db, mine.clubId, { name: "Elm City Kite Flyers", short_name: "ECKF", category: "other", description: "Kite flying on the Green.", status: "active" });
    expect(await names("bob1", "kite")).toEqual(["Elm City Kite Flyers"]);
    expect(await countUnreviewedClubs(db)).toBe(0);
  });

  test("rejecting hides the club and drops the memberships claimed in it", async () => {
    const m = await createSelfReport(db, "ann1", { clubName: "Totally Made Up Society of Nothing" });
    await rejectClub(db, m.clubId);
    expect((await db.select().from(clubs).where(eq(clubs.id, m.clubId)))[0].status).toBe("hidden");
    expect(await db.select().from(memberships).where(eq(memberships.clubId, m.clubId))).toHaveLength(0);
    expect(await names("ann1", "made up")).toEqual([]);
    // Already decided: it cannot be rejected or merged again.
    await expect(rejectClub(db, m.clubId)).rejects.toMatchObject({ code: "invalid_state" });
    // Typed again, the name becomes one new club to check (not a fresh copy for every person who types it).
    const again = await createSelfReport(db, "ann1", { clubName: "Totally Made Up Society of Nothing" });
    const second = await createSelfReport(db, "cy1", { clubName: "Totally Made Up Society of Nothing" });
    expect(again.clubId).not.toBe(m.clubId);
    expect(second.clubId).toBe(again.clubId);
    await rejectClub(db, again.clubId);
  });

  test("merging moves the members to the existing club and remembers the name", async () => {
    const ydn = (await resolveClub(db, "Yale Daily News")).club!;
    await createSelfReport(db, "bob1", { clubId: ydn.id });
    const dup = await createSelfReport(db, "ann1", { clubName: "Oldest College Daily Newsroom" });
    await createSelfReport(db, "bob1", { clubId: dup.clubId });
    const [waiting] = await listUnreviewedClubs(db);
    expect(waiting.name).toBe("Oldest College Daily Newsroom");

    await mergeClub(db, dup.clubId, ydn.id);
    const inYdn = (await db.select().from(memberships).where(eq(memberships.clubId, ydn.id))).map((r) => r.netid).sort();
    expect(inYdn).toEqual(["ann1", "bob1"]);
    expect(await db.select().from(memberships).where(eq(memberships.clubId, dup.clubId))).toHaveLength(0);
    expect((await db.select().from(clubs).where(eq(clubs.id, dup.clubId)))[0].status).toBe("hidden");
    // The name now leads to the real club.
    expect((await resolveClub(db, "Oldest College Daily Newsroom")).club?.id).toBe(ydn.id);
    await expect(mergeClub(db, dup.clubId, ydn.id)).rejects.toMatchObject({ code: "invalid_state" });
  });
});
