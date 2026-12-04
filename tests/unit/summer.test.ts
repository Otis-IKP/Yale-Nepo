import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/server/db/client";
import { listClubMembers, listClubs } from "@/server/clubs/service";
import { resolveClub } from "@/server/clubs/resolve";
import { clubs, jobs, memberships, people, summerExperiences } from "@/server/db/schema";
import { employerFingerprint, employerKey, syncEmployers, importSummerExperiences, parseCsv, peerListRows, type DirectoryByEmail } from "@/server/experiences/summer";
import { createIntro, draftIntro } from "@/server/intros/service";
import { createSelfReport, listMyMemberships } from "@/server/memberships/service";
import { searchPaths } from "@/server/paths/service";
import { deleteAccount, updateMe } from "@/server/me/service";
import { createTestDb } from "../helpers/db";
import { currentUser, makeFriends, makePerson, makeUser } from "../helpers/factory";

let db: Db;
let close: () => Promise<void>;

const CSV = [
  "First,Last,Email,Major,Class Year (after position),Type of Position,Field Research Project,City,State,Country (if outside U.S.),Employer,Employer: Industry,Employer: Function",
  'Ada,Intern,ADA.INTERN@yale.edu,Economics,Junior,"Internship, paid",,New York,New York,,"Smith, Jones & Co",Finance/Insurance/Real Estate,Finance',
  "Ada,Intern,ada.intern@yale.edu,Economics,Junior,Volunteer work,,New Haven,Connecticut,,Soup Kitchen,,",
  "Ben,Study,ben.study@yale.edu,History,Senior,Language Study,,Paris,,France,,,",
  "Cy,Hidden,cy.hidden@yale.edu,Physics,Senior,\"Internship, paid\",,Boston,Massachusetts,,Hidden Labs,Technology,Engineering",
  "Dee,Unknown,dee.unknown@yale.edu,Art,Senior,\"Internship, unpaid\",,Austin,Texas,,Gallery,Fine & Visual Arts,",
  "Eve,User,eve.user@yale.edu,English,Junior,\"Internship, paid\",,London,,United Kingdom,Publisher Ltd,Publishing/Media/Journalism,Writing/Editing",
].join("\r\n");

/** Stands in for the Yale directory: Ada is new to NEPO, Cy and Eve are already known, Dee is not at Yale College. */
const yale = (netid: string, first: string, last: string) => ({
  netid,
  upi: null,
  first_name: first,
  preferred_name: null,
  last_name: last,
  email: `${first}.${last}@yale.edu`.toLowerCase(),
  school_code: "YC",
  school: "Yale College",
  college: "Pierson",
  year: 2027,
  major: "Economics",
  image: null,
});
const DIRECTORY = [yale("ai1", "Ada", "Intern"), yale("ch1", "Cy", "Hidden"), yale("eu1", "Eve", "User")];
const directory: DirectoryByEmail = async (emails) => DIRECTORY.filter((p) => emails.includes(p.email));
const load = () => importSummerExperiences(db, peerListRows(CSV), 2025, directory);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await makePerson(db, "ch1", { firstName: "Cy", lastName: "Hidden", visibility: "hidden" });
  await makeUser(db, "eu1", { person: { firstName: "Eve", lastName: "User" } });
});
afterAll(() => close());

describe("summer peer list", () => {
  test("CSV parsing keeps commas and quotes inside quoted fields", () => {
    expect(parseCsv('a,"b, ""c""",d\r\n"line\nbreak",,x\n')).toEqual([
      ["a", 'b, "c"', "d"],
      ["line\nbreak", "", "x"],
    ]);
    expect(() => peerListRows("First,Last\nA,B")).toThrow(/no "Email" column/);
  });

  test("finds each person in the directory by email, keeps rows with an employer for listed people, and never stores the email or major", async () => {
    const stats = await load();
    expect(stats).toEqual({
      employers: 3, // Smith Jones, Soup Kitchen, Publisher Ltd
      rows: 6,
      imported: 3,
      people: 2,
      skipped_no_employer: 1, // Ben: language study, no employer
      skipped_not_in_directory: 1, // Dee
      skipped_hidden: 1, // Cy
    });
    const rows = await db.select().from(summerExperiences);
    expect(rows.find((r) => r.employer === "Smith, Jones & Co")).toMatchObject({
      netid: "ai1",
      summerYear: 2025,
      kind: "Internship, paid",
      industry: "Finance/Insurance/Real Estate",
      jobFunction: "Finance",
      city: "New York",
      state: "New York",
      country: null,
      source: "ocs_peer_list_2025",
    });
    // Ada was not in NEPO before: she is saved like any directory person, without her email or major.
    const [ada] = await db.select().from(people).where(eq(people.netid, "ai1"));
    expect(ada).toMatchObject({ firstName: "Ada", college: "Pierson", year: 2027, email: null, major: null, visibility: "listed" });
    // Looking Cy up did not un-hide him.
    expect((await db.select().from(people).where(eq(people.netid, "ch1")))[0].visibility).toBe("hidden");
    const stored = JSON.stringify(rows);
    for (const secret of ["@yale.edu", "Economics", "English", "Junior", "Hidden Labs", "Gallery"]) expect(stored).not.toContain(secret);
  });

  test("each employer becomes an organisation that works like a club: search, why, draft and intro", async () => {
    expect(employerKey("The Smith, Jones & Co.")).toBe(employerKey("smith jones and co"));
    // "N/A" typed into the employer box is not a company.
    await db.insert(summerExperiences).values({ netid: "ai1", summerYear: 2025, employer: "N/A", source: "test" });
    // Neither is an entry that names a person, when it is on the hidden list (kept as fingerprints).
    await db.insert(summerExperiences).values({ netid: "ai1", summerYear: 2025, employer: "Professor Pat Example", source: "test" });
    await syncEmployers(
      db,
      new Map([[employerKey("Smith, Jones and Co."), "Law firm in New Haven."]]),
      new Set([employerFingerprint("professor pat example")]),
    );
    expect(await db.select().from(clubs).where(eq(clubs.name, "N/A"))).toHaveLength(0);
    expect(await db.select().from(clubs).where(eq(clubs.name, "Professor Pat Example"))).toHaveLength(0);
    // A description from the employers file lands on the company, however its name was spelled.
    expect((await db.select().from(clubs).where(eq(clubs.name, "Smith, Jones & Co")))[0].description).toBe("Law firm in New Haven.");
    await db.delete(summerExperiences).where(eq(summerExperiences.source, "test"));
    // Found by a path search, never when resolving a club someone typed or listed on LinkedIn.
    expect((await resolveClub(db, "Smith, Jones & Co")).club).toBeNull();
    const org = (await resolveClub(db, "smith jones and co", { kind: "any" })).club!;
    expect(org).toMatchObject({ kind: "employer", name: "Smith, Jones & Co", status: "active" });

    const viewer = { netid: "rq1", isDemo: false };
    await makeUser(db, "rq1", { person: { firstName: "Rae", lastName: "Quester" } });
    await makeFriends(db, "rq1", "ai1");
    // The club list stays clubs only; companies are their own list.
    expect((await listClubs(db, viewer)).some((c) => c.kind === "employer")).toBe(false);
    expect((await listClubs(db, viewer, { kind: "employer" })).map((c) => [c.name, c.member_count])).toEqual([
      ["Publisher Ltd", 1],
      ["Smith, Jones & Co", 1],
      ["Soup Kitchen", 1],
    ]);
    expect(await listClubMembers(db, viewer, org.id)).toMatchObject([
      { person: { netid: "ai1" }, title: "Summer intern, 2025", status: "claimed" },
    ]);

    const search = await searchPaths(db, { requesterNetid: "rq1", clubId: org.id, channel: "app" });
    expect(search.club.kind).toBe("employer");
    expect(search.results).toHaveLength(1);
    expect(search.results[0].why).toBe("Ada is your friend and interned at Smith, Jones & Co in summer 2025.");
    // Nothing to crawl or research for an employer.
    expect(search.pending_research).toBe(false);
    expect(await db.select().from(jobs)).toHaveLength(0);

    const { message } = await draftIntro(db, { requesterNetid: "rq1", searchId: search.search_id, connectorNetid: "ai1" });
    expect(message).toMatch(/Ada/);
    expect(message).toMatch(/Smith, Jones & Co/);
    expect(message).not.toMatch(/recruit|join/i);
    const intro = await createIntro(db, { requesterNetid: "rq1", searchId: search.search_id, connectorNetid: "ai1", message, channel: "app" });
    expect(intro.club).toMatchObject({ kind: "employer", name: "Smith, Jones & Co" });

    // Nobody adds themselves to an employer, and summer work stays out of "My clubs".
    await expect(createSelfReport(db, "rq1", { clubId: org.id })).rejects.toMatchObject({ code: "invalid_request" });
    expect(await listMyMemberships(db, "eu1")).toEqual([]);
  });

  test("loading the same summer again replaces it instead of doubling it", async () => {
    await load();
    expect(await db.select().from(summerExperiences)).toHaveLength(3);
    expect(await db.select().from(memberships).where(eq(memberships.source, "ocs_peer_list"))).toHaveLength(3);
    expect(await db.select().from(clubs).where(eq(clubs.kind, "employer"))).toHaveLength(3);
  });

  test("hiding yourself or deleting your account removes your rows, and a later import leaves you out", async () => {
    const eve = await currentUser(db, "eu1");
    await updateMe(db, eve, { visibility: "hidden" });
    expect(await db.select().from(summerExperiences).where(eq(summerExperiences.netid, "eu1"))).toHaveLength(0);
    expect(await db.select().from(memberships).where(eq(memberships.netid, "eu1"))).toHaveLength(0);
    expect((await load()).skipped_hidden).toBe(2);

    await db.update(people).set({ visibility: "listed" }).where(eq(people.netid, "eu1"));
    await load();
    expect(await db.select().from(summerExperiences).where(eq(summerExperiences.netid, "eu1"))).toHaveLength(1);
    await deleteAccount(db, await currentUser(db, "eu1"));
    expect(await db.select().from(summerExperiences).where(eq(summerExperiences.netid, "eu1"))).toHaveLength(0);
  });
});
