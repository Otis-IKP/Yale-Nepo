import { randomBytes } from "node:crypto";
import { and, asc, eq, lt, or } from "drizzle-orm";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import type { Db } from "@/server/db/client";
import { friendships, people, users, type Person, type User } from "@/server/db/schema";
import { env } from "@/server/env";
import { DEMO_VISITOR_SOURCE } from "@/server/privacy/visibility";
import { purgePeople } from "@/server/tasks/seed";

/**
 * Demo sign-in: a way into a deployed NEPO without a Yale email, for showing the
 * app. It exists only while DEMO_LOGIN_CODE is set, needs that code, and can
 * only ever sign in as a seeded demo account (`people.is_demo`), never as a
 * real NetID. Real accounts stay behind email sign-in.
 */
export function demoLoginCode(): string | null {
  return env().DEMO_LOGIN_CODE ?? null;
}

export type DemoAccount = { netid: string; name: string };

/** The seeded demo people who have an account, for the picker on the sign-in page. */
export async function listDemoAccounts(db: Db): Promise<DemoAccount[]> {
  const rows = await db
    .select({ netid: people.netid, first: people.firstName, last: people.lastName })
    .from(users)
    .innerJoin(people, eq(people.netid, users.netid))
    .where(and(eq(people.isDemo, true), eq(people.directorySource, "demo")))
    .orderBy(asc(people.firstName));
  return rows.map((r) => ({ netid: r.netid, name: `${r.first} ${r.last}`.trim() }));
}

export async function isDemoAccount(db: Db, netid: string): Promise<boolean> {
  const [row] = await db
    .select({ netid: users.netid })
    .from(users)
    .innerJoin(people, eq(people.netid, users.netid))
    .where(and(eq(users.netid, netid), eq(people.isDemo, true), eq(people.directorySource, "demo")));
  return Boolean(row);
}

/*
 * The public demo. With DEMO_PUBLIC=1 anyone can open the app from the website without a Yale email.
 * Each visitor is given a throwaway copy of the demo student Maya, with her friends, in a world where
 * every other student is made up (`pnpm db:seed --world`). A visitor sees no real person, reaches
 * neither the Yale directory nor any research agent, and is deleted a day later.
 */

/** The seeded student each visitor starts as a copy of. */
export const DEMO_TEMPLATE_NETID = "demo_maya";
const VISIT_TTL_MS = 24 * 60 * 60 * 1000;

export function publicDemoEnabled(): boolean {
  return env().DEMO_PUBLIC;
}

/** Create this visit's student: Maya's profile and friendships under a new NetID, already onboarded. */
export async function startDemoVisit(db: Db, caller: string): Promise<{ user: User; person: Person }> {
  if (!publicDemoEnabled()) throw new AppError("demo_login_disabled", "The demo is not available.");
  await rateLimit(db, `demo-visit:${caller}`, 12, 60 * 60_000);
  await rateLimit(db, "demo-visit:all", 600, 60 * 60_000);
  const [template] = await db.select().from(people).where(and(eq(people.netid, DEMO_TEMPLATE_NETID), eq(people.isDemo, true)));
  if (!template) throw new AppError("demo_login_disabled", "The demo has not been set up yet.");

  const netid = `demo_v_${randomBytes(6).toString("hex")}`;
  return db.transaction(async (tx) => {
    const [person] = await tx
      .insert(people)
      .values({
        netid,
        firstName: template.firstName,
        lastName: template.lastName,
        college: template.college,
        year: template.year,
        school: template.school,
        schoolCode: template.schoolCode,
        directorySource: DEMO_VISITOR_SOURCE,
        isDemo: true,
      })
      .returning();
    const [user] = await tx.insert(users).values({ netid, onboardingDoneAt: new Date(), lastSeenAt: new Date() }).returning();
    const theirs = await tx
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterNetid, template.netid), eq(friendships.addresseeNetid, template.netid)));
    const copies = theirs
      .filter((f) => f.status === "accepted" || f.status === "pending")
      .map((f) => ({
        requesterNetid: f.requesterNetid === template.netid ? netid : f.requesterNetid,
        addresseeNetid: f.addresseeNetid === template.netid ? netid : f.addresseeNetid,
        status: f.status,
        respondedAt: f.respondedAt,
      }));
    if (copies.length > 0) await tx.insert(friendships).values(copies);
    return { user, person };
  });
}

/** Delete demo visitors more than a day old, with everything they did. Called from the cron. */
export async function purgeOldDemoVisits(db: Db, now = Date.now()): Promise<{ removed: number }> {
  const old = await db
    .select({ netid: people.netid })
    .from(people)
    .where(and(eq(people.directorySource, DEMO_VISITOR_SOURCE), lt(people.createdAt, new Date(now - VISIT_TTL_MS))))
    .limit(2000);
  const netids = old.map((o) => o.netid);
  for (let i = 0; i < netids.length; i += 200) await purgePeople(db, netids.slice(i, i + 200));
  return { removed: netids.length };
}
