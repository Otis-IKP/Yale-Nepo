import { and, eq, inArray, ne, or, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { memberships, people } from "@/server/db/schema";

/** Membership statuses anyone other than the owner or an admin may see or route through. */
export const VISIBLE_MEMBERSHIP_STATUSES = ["verified", "likely", "claimed"] as const;
/** Statuses that are hidden from everyone but the owner and admins, and never used in paths. */
export const HIDDEN_MEMBERSHIP_STATUSES = ["unverified", "disputed", "rejected"] as const;

/**
 * Who is looking. `demoOnly` marks a visitor to the public demo (auth/demo.ts), who must never be shown a
 * real person.
 */
export type Viewer = { netid: string; isDemo: boolean; demoOnly?: boolean };

/** `people.directory_source` of the throwaway student a visitor to the public demo is given. */
export const DEMO_VISITOR_SOURCE = "demo_visitor";

export function viewerOf(person: { netid: string; isDemo: boolean; directorySource: string }): Viewer {
  return { netid: person.netid, isDemo: person.isDemo, demoOnly: isDemoVisitor(person) };
}

/**
 * SQL condition for "this people row may be shown to this viewer". Nobody sees a hidden person.
 * - A real viewer sees only real people.
 * - A visitor to the public demo sees only made-up people, and of the other visitors nobody.
 * - A seeded demo account (behind the demo code) sees everyone listed except visitors.
 */
export function visiblePerson(viewer: { isDemo: boolean; netid?: string; demoOnly?: boolean }): SQL {
  const listed = eq(people.visibility, "listed");
  if (!viewer.isDemo) return and(listed, eq(people.isDemo, false))!;
  const notAVisitor = ne(people.directorySource, DEMO_VISITOR_SOURCE);
  if (!viewer.demoOnly) return and(listed, notAVisitor)!;
  return and(listed, eq(people.isDemo, true), viewer.netid ? or(notAVisitor, eq(people.netid, viewer.netid))! : notAVisitor)!;
}

/** The same rule for one row already loaded. */
export function personVisibleTo(person: { visibility: string; isDemo: boolean; directorySource: string; netid: string }, viewer: Viewer): boolean {
  if (person.visibility !== "listed") return false;
  if (!viewer.isDemo) return !person.isDemo;
  if (person.directorySource === DEMO_VISITOR_SOURCE) return person.netid === viewer.netid;
  return viewer.demoOnly ? person.isDemo : true;
}

/** SQL condition for a membership that may be shown and used in path finding. */
export function visibleMembership(): SQL {
  return and(
    inArray(memberships.status, [...VISIBLE_MEMBERSHIP_STATUSES]),
    or(eq(memberships.isCurrent, true), eq(memberships.role, "alum")),
  )!;
}

export function isVisibleStatus(status: string): boolean {
  return (VISIBLE_MEMBERSHIP_STATUSES as readonly string[]).includes(status);
}

/** A visitor to the public demo (auth/demo.ts): a throwaway made-up student, not a seeded demo account. */
export function isDemoVisitor(person: { isDemo: boolean; directorySource: string }): boolean {
  return person.isDemo && person.directorySource === DEMO_VISITOR_SOURCE;
}

export async function isDemoVisitorNetid(db: Pick<Db, "select">, netid: string): Promise<boolean> {
  const [row] = await db
    .select({ netid: people.netid })
    .from(people)
    .where(and(eq(people.netid, netid), eq(people.isDemo, true), eq(people.directorySource, DEMO_VISITOR_SOURCE)));
  return Boolean(row);
}
