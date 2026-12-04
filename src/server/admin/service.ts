import { and, desc, eq, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import { AppError } from "@/lib/errors";
import { addAliases } from "@/server/clubs/aliases";
import { resolveClub, toClubCard } from "@/server/clubs/resolve";
import { CLUB_CATEGORIES } from "@/server/clubs/service";
import type { Db } from "@/server/db/client";
import { agentRuns, clubAliases, clubs, intros, jobs, memberships, pathSearches, people, unmatchedRosterNames } from "@/server/db/schema";
import { enqueue } from "@/server/jobs/queue";
import { upsertMembership } from "@/server/memberships/service";
import { classifySource } from "@/server/claude/evidence";

export async function listJobs(db: Db, opts: { status?: string; limit?: number } = {}) {
  const counts = await db.select({ status: jobs.status, n: sql<number>`count(*)::int` }).from(jobs).groupBy(jobs.status);
  const rows = await db
    .select()
    .from(jobs)
    .where(opts.status ? eq(jobs.status, opts.status) : undefined)
    .orderBy(desc(jobs.updatedAt))
    .limit(opts.limit ?? 50);
  return {
    counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number>,
    jobs: rows.map((j) => ({
      id: j.id,
      type: j.type,
      status: j.status,
      attempts: j.attempts,
      // Payloads can hold uploaded text while a job is in flight; admins see keys only.
      payload_keys: Object.keys((j.payload ?? {}) as object),
      dedupe_key: j.dedupeKey,
      error: j.error,
      result: j.result,
      run_after: j.runAfter.toISOString(),
      finished_at: j.finishedAt?.toISOString() ?? null,
      created_at: j.createdAt.toISOString(),
    })),
  };
}

export async function retryJob(db: Db, id: string) {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
  if (!job) throw new AppError("job_not_found", "That job does not exist.");
  if (job.status === "running") throw new AppError("invalid_state", "That job is running.");
  await db
    .update(jobs)
    .set({ status: "queued", attempts: 0, runAfter: new Date(), lockedAt: null, finishedAt: null, error: null })
    .where(eq(jobs.id, id));
  return { ok: true };
}

export async function listAgentRuns(db: Db, jobId?: string) {
  const rows = await db
    .select()
    .from(agentRuns)
    .where(jobId ? eq(agentRuns.jobId, jobId) : undefined)
    .orderBy(desc(agentRuns.createdAt))
    .limit(50);
  return rows.map((r) => ({
    id: r.id,
    job_id: r.jobId,
    agent: r.agent,
    model: r.model,
    input: r.input,
    output: r.output,
    citations: r.citations,
    duration_ms: r.durationMs,
    error: r.error,
    created_at: r.createdAt.toISOString(),
  }));
}

export async function crawlClub(db: Db, clubId: string) {
  const [club] = await db.select().from(clubs).where(eq(clubs.id, clubId));
  if (!club) throw new AppError("club_not_found", "That club does not exist.");
  const { enqueued } = await enqueue(db, "crawl_roster", { club_id: club.id }, { force: true });
  return { enqueued };
}

/** Queue a roster crawl for every active club. Respects the per-club TTL unless forced. */
export async function crawlAllClubs(db: Db, force = false) {
  const rows = await db
    .select({ id: clubs.id })
    .from(clubs)
    .where(and(ne(clubs.status, "hidden"), eq(clubs.kind, "club")));
  let enqueued = 0;
  for (const c of rows) {
    const res = await enqueue(db, "crawl_roster", { club_id: c.id }, { force });
    if (res.enqueued) enqueued++;
  }
  return { clubs: rows.length, enqueued };
}

export async function updateClub(
  db: Db,
  id: string,
  patch: {
    name?: string;
    short_name?: string | null;
    category?: string;
    website?: string | null;
    description?: string | null;
    status?: "active" | "unreviewed" | "hidden";
  },
) {
  if (patch.category && !(CLUB_CATEGORIES as readonly string[]).includes(patch.category)) {
    throw new AppError("invalid_request", "Unknown category.");
  }
  const [club] = await db
    .update(clubs)
    .set({
      ...(patch.name ? { name: patch.name.trim() } : {}),
      ...(patch.short_name !== undefined ? { shortName: patch.short_name?.trim() || null } : {}),
      ...(patch.category ? { category: patch.category } : {}),
      ...(patch.website !== undefined ? { website: patch.website?.trim() || null } : {}),
      ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}),
      ...(patch.status ? { status: patch.status } : {}),
    })
    .where(eq(clubs.id, id))
    .returning();
  if (!club) throw new AppError("club_not_found", "That club does not exist.");
  return { ...toClubCard(club), status: club.status };
}

const SOURCE_LABEL: Record<string, string> = {
  self_report: "typed it in",
  linkedin_pdf: "on their LinkedIn",
  linkedin_url: "on their LinkedIn",
  public_roster: "on a public roster",
  web_research: "found by research",
};

/**
 * Clubs waiting for an admin to confirm they exist: ones a student typed in, or that a LinkedIn import
 * or research named for the first time. Each comes with what helps to decide: who is in it and how it
 * got here, whether the roster crawl found a site, and existing clubs with a similar name (a likely
 * duplicate to merge into).
 */
export async function listUnreviewedClubs(db: Db) {
  const rows = await db.select().from(clubs).where(eq(clubs.status, "unreviewed")).orderBy(desc(clubs.createdAt)).limit(100);
  if (rows.length === 0) return [];
  const members = await db
    .select({ clubId: memberships.clubId, source: memberships.source, first: people.firstName, last: people.lastName, netid: people.netid })
    .from(memberships)
    .innerJoin(people, eq(people.netid, memberships.netid))
    .where(inArray(memberships.clubId, rows.map((c) => c.id)));
  const out = [];
  for (const c of rows) {
    const mine = members.filter((m) => m.clubId === c.id);
    const similar = (await resolveClub(db, c.name)).candidates.filter((x) => x.id !== c.id && x.status === "active").slice(0, 3);
    out.push({
      ...toClubCard(c),
      status: c.status,
      website: c.website,
      description: c.description,
      category: c.category,
      created_at: c.createdAt.toISOString(),
      roster_crawled_at: c.rosterCrawledAt?.toISOString() ?? null,
      member_count: mine.length,
      added_by: mine.slice(0, 5).map((m) => ({ netid: m.netid, name: `${m.first} ${m.last}`.trim(), how: SOURCE_LABEL[m.source] ?? m.source })),
      similar: similar.map((x) => ({ id: x.id, name: x.name, slug: x.slug })),
    });
  }
  return out;
}

export async function countUnreviewedClubs(db: Db): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(clubs).where(eq(clubs.status, "unreviewed"));
  return row?.n ?? 0;
}

async function unreviewedClub(db: Db, id: string) {
  const [club] = await db.select().from(clubs).where(eq(clubs.id, id));
  if (!club) throw new AppError("club_not_found", "That club does not exist.");
  if (club.status !== "unreviewed") throw new AppError("invalid_state", "That club is not waiting for review.");
  return club;
}

/** The club does not exist (or should not be listed): hide it and drop the memberships people claimed in it. */
export async function rejectClub(db: Db, id: string) {
  const club = await unreviewedClub(db, id);
  await db.transaction(async (tx) => {
    await tx.delete(memberships).where(eq(memberships.clubId, club.id));
    // Free the name: if someone types it again it becomes a new club to check, found by that name.
    await tx.delete(clubAliases).where(eq(clubAliases.clubId, club.id));
    await tx.update(clubs).set({ status: "hidden" }).where(eq(clubs.id, club.id));
  });
  return { ok: true };
}

/**
 * The club is one NEPO already has under another name: move its members, searches and intros to that
 * club, remember the name as an alias so it resolves there next time, and hide the duplicate.
 */
export async function mergeClub(db: Db, id: string, intoId: string) {
  const club = await unreviewedClub(db, id);
  if (id === intoId) throw new AppError("invalid_request", "Pick a different club to merge into.");
  const [target] = await db.select().from(clubs).where(eq(clubs.id, intoId));
  if (!target || target.status !== "active" || target.kind !== "club") {
    throw new AppError("club_not_found", "Pick a listed club to merge into.");
  }
  await db.transaction(async (tx) => {
    // Someone already in the target keeps that membership; everyone else moves across.
    const already = tx.select({ netid: memberships.netid }).from(memberships).where(eq(memberships.clubId, target.id));
    await tx.update(memberships).set({ clubId: target.id }).where(and(eq(memberships.clubId, club.id), notInArray(memberships.netid, already)));
    await tx.delete(memberships).where(eq(memberships.clubId, club.id));
    await tx.update(pathSearches).set({ clubId: target.id }).where(eq(pathSearches.clubId, club.id));
    await tx.update(intros).set({ clubId: target.id }).where(eq(intros.clubId, club.id));
    await tx.delete(clubAliases).where(eq(clubAliases.clubId, club.id));
    await addAliases(tx, target.id, [club.name]);
    await tx.update(clubs).set({ status: "hidden" }).where(eq(clubs.id, club.id));
  });
  return { ok: true, into: toClubCard(target) };
}

export async function listUnmatchedNames(db: Db) {
  const rows = await db
    .select({ u: unmatchedRosterNames, club: clubs })
    .from(unmatchedRosterNames)
    .innerJoin(clubs, eq(clubs.id, unmatchedRosterNames.clubId))
    .where(isNull(unmatchedRosterNames.resolvedNetid))
    .orderBy(desc(unmatchedRosterNames.createdAt))
    .limit(100);
  return rows.map((r) => ({
    id: r.u.id,
    full_name: r.u.fullName,
    role_title: r.u.roleTitle,
    source_url: r.u.sourceUrl,
    club: toClubCard(r.club),
  }));
}

/** An admin picks the directory person a roster name refers to; `netid: null` dismisses the name. */
export async function resolveRosterName(db: Db, id: string, netid: string | null) {
  const [row] = await db
    .select({ u: unmatchedRosterNames, club: clubs })
    .from(unmatchedRosterNames)
    .innerJoin(clubs, eq(clubs.id, unmatchedRosterNames.clubId))
    .where(eq(unmatchedRosterNames.id, id));
  if (!row) throw new AppError("not_found", "That roster name does not exist.");
  if (!netid) {
    await db.delete(unmatchedRosterNames).where(eq(unmatchedRosterNames.id, id));
    return { resolved: false };
  }
  const [person] = await db
    .select()
    .from(people)
    .where(and(eq(people.netid, netid.toLowerCase()), eq(people.visibility, "listed")));
  if (!person) throw new AppError("person_not_found", "No listed person with that NetID.");
  if (row.u.sourceUrl) {
    await upsertMembership(db, {
      netid: person.netid,
      clubId: row.club.id,
      role: /president|chair|director|editor|captain|board|treasurer|secretary/i.test(row.u.roleTitle ?? "")
        ? "board"
        : "member",
      title: row.u.roleTitle,
      status: "verified",
      source: "public_roster",
      evidence: [
        {
          url: row.u.sourceUrl,
          quote: `${row.u.fullName}${row.u.roleTitle ? `, ${row.u.roleTitle}` : ""}`,
          source_type: classifySource(row.u.sourceUrl, row.club.website),
        },
      ],
    });
  }
  await db.update(unmatchedRosterNames).set({ resolvedNetid: person.netid }).where(eq(unmatchedRosterNames.id, id));
  return { resolved: true };
}
