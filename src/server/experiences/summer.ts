import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { and, desc, eq, inArray } from "drizzle-orm";
import { addAliases, slugify } from "@/server/clubs/aliases";
import { uniqueSlug } from "@/server/clubs/service";
import type { Db } from "@/server/db/client";
import { clubs, memberships, people, summerExperiences } from "@/server/db/schema";
import { upsertFromDirectory } from "@/server/people/service";
import { yaliesPeople } from "@/server/yalies/client";
import type { YaliesPerson } from "@/server/yalies/types";

/** One row of the career office's summer peer list, by its column headings. */
export type PeerListRow = {
  email: string;
  kind: string;
  employer: string;
  industry: string;
  jobFunction: string;
  city: string;
  state: string;
  country: string;
};

/** Memberships written from the peer list carry this source, so they can be rebuilt or removed as a set. */
export const PEER_LIST_SOURCE = "ocs_peer_list";

export type ImportStats = {
  employers: number;
  rows: number;
  imported: number;
  people: number;
  skipped_no_employer: number;
  skipped_not_in_directory: number;
  skipped_hidden: number;
};

const HEADINGS: Record<keyof PeerListRow, string> = {
  email: "Email",
  kind: "Type of Position",
  employer: "Employer",
  industry: "Employer: Industry",
  jobFunction: "Employer: Function",
  city: "City",
  state: "State",
  country: "Country (if outside U.S.)",
};

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

/** Reads the peer list by heading, so extra or reordered columns (name, major, class year) are simply ignored. */
export function peerListRows(csv: string): PeerListRow[] {
  const [header, ...body] = parseCsv(csv);
  if (!header) return [];
  const at = Object.fromEntries(
    Object.entries(HEADINGS).map(([key, heading]) => {
      const i = header.findIndex((h) => h.trim().toLowerCase() === heading.toLowerCase());
      if (i < 0) throw new Error(`The file has no "${heading}" column.`);
      return [key, i];
    }),
  ) as Record<keyof PeerListRow, number>;
  const cell = (r: string[], key: keyof PeerListRow) => (r[at[key]] ?? "").trim();
  return body.map((r) => ({
    email: cell(r, "email").toLowerCase(),
    kind: cell(r, "kind"),
    employer: cell(r, "employer"),
    industry: cell(r, "industry"),
    jobFunction: cell(r, "jobFunction"),
    city: cell(r, "city"),
    state: cell(r, "state"),
    country: cell(r, "country"),
  }));
}

export type DirectoryByEmail = (emails: string[]) => Promise<YaliesPerson[]>;

/** Looks the emails up in the Yale directory, a batch at a time. A batch the API refuses is halved and retried. */
export const yaliesByEmail: DirectoryByEmail = async (emails) => {
  const found: YaliesPerson[] = [];
  const lookup = async (batch: string[]): Promise<void> => {
    try {
      found.push(...(await yaliesPeople({ filters: { email: batch }, page_size: Math.max(batch.length * 2, 20) })));
    } catch (err) {
      if (batch.length === 1) throw err;
      const half = Math.ceil(batch.length / 2);
      await lookup(batch.slice(0, half));
      await lookup(batch.slice(half));
    }
  };
  for (let i = 0; i < emails.length; i += 40) {
    await lookup(emails.slice(i, i + 40));
    await new Promise((r) => setTimeout(r, 200));
  }
  return found;
};

/**
 * Loads one summer's peer list. NEPO stores no email addresses, so each row's
 * email is looked up in the Yale directory to find the NetID, the person is
 * saved the way every directory person is (name, college, year, photo), and
 * the email is dropped. A row is kept only if it names an employer and the
 * person is in the directory and not hidden. Re-running replaces that summer's
 * rows from the same source, so an updated file can be loaded again.
 */
export async function importSummerExperiences(
  db: Db,
  rows: PeerListRow[],
  summerYear: number,
  directory: DirectoryByEmail = yaliesByEmail,
): Promise<ImportStats> {
  const source = `ocs_peer_list_${summerYear}`;
  const stats: ImportStats = {
    employers: 0,
    rows: rows.length,
    imported: 0,
    people: 0,
    skipped_no_employer: 0,
    skipped_not_in_directory: 0,
    skipped_hidden: 0,
  };
  const withEmployer = rows.filter((r) => r.employer && r.email);
  stats.skipped_no_employer = rows.length - withEmployer.length;

  const emails = [...new Set(withEmployer.map((r) => r.email))];
  const byEmail = new Map<string, { netid: string; visibility: string }>();
  for (const found of await directory(emails)) {
    if (!found.email || !emails.includes(found.email.toLowerCase())) continue;
    // Saves the directory fields only; an existing person keeps their own visibility.
    const person = await upsertFromDirectory(db, found);
    byEmail.set(found.email.toLowerCase(), { netid: person.netid, visibility: person.visibility });
  }

  const values: (typeof summerExperiences.$inferInsert)[] = [];
  const seen = new Set<string>();
  for (const r of withEmployer) {
    const person = byEmail.get(r.email);
    if (!person) {
      stats.skipped_not_in_directory++;
      continue;
    }
    if (person.visibility !== "listed") {
      stats.skipped_hidden++;
      continue;
    }
    seen.add(person.netid);
    values.push({
      netid: person.netid,
      summerYear,
      kind: r.kind || null,
      employer: r.employer,
      industry: r.industry || null,
      jobFunction: r.jobFunction || null,
      city: r.city || null,
      state: r.state || null,
      country: r.country || null,
      source,
    });
  }

  await db.transaction(async (tx) => {
    await tx.delete(summerExperiences).where(and(eq(summerExperiences.source, source), eq(summerExperiences.summerYear, summerYear)));
    for (let i = 0; i < values.length; i += 500) await tx.insert(summerExperiences).values(values.slice(i, i + 500));
  });
  stats.imported = values.length;
  stats.people = seen.size;
  stats.employers = (await syncEmployers(db)).employers;
  return stats;
}

const LEGAL_SUFFIX = /\s+(inc|incorporated|llc|llp|lp|ltd|limited|corp|corporation|co|company|plc)$/;

/** Two spellings of one employer share a key: case, punctuation, "The" and "Inc."/"LLC" endings are ignored. */
export function employerKey(name: string): string {
  let s = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the /, "");
  while (LEGAL_SUFFIX.test(s)) s = s.replace(LEGAL_SUFFIX, "");
  return s;
}

/** What students type when there was no employer. These never become a company. */
const NOT_AN_EMPLOYER = new Set(["na", "n a", "none", "no", "nil", "tbd", "unknown", "various", "not applicable", "self", "self employed", "myself"]);

/** The peer list's "Type of Position" as the short title shown beside a person, e.g. "Summer intern, 2025". */
export function summerTitle(kind: string | null, year: number): string {
  const k = kind?.toLowerCase() ?? "";
  const what = k.includes("intern")
    ? "Summer intern"
    : k.includes("research")
      ? "Summer research"
      : k.includes("volunteer")
        ? "Summer volunteer"
        : k.includes("study")
          ? "Summer study"
          : k.includes("job")
            ? "Summer job"
            : "Summer";
  return what === "Summer" ? `Summer ${year}` : `${what}, ${year}`;
}

/**
 * Makes summer work behave like a club. Every employer in `summer_experiences`
 * gets an organisation of kind `employer` (found again by its key, so spelling
 * variants share one), and every listed student who worked there gets a
 * self-reported membership in it. Path finding, intros and the organisation
 * page then work exactly as they do for clubs. Rebuilt from scratch each time,
 * so it always matches the table.
 */
/**
 * One-line descriptions of employers, from scripts/data/employers.json, by employer key. They were written
 * from a web search of each name; an employer that could not be identified has none.
 */
export function employerDescriptions(): Map<string, string> {
  const out = new Map<string, string>();
  try {
    const file = path.join(process.cwd(), "scripts/data/employers.json");
    for (const e of JSON.parse(fs.readFileSync(file, "utf8")) as { name: string; description: string }[]) {
      if (e.description) out.set(employerKey(e.name), e.description);
    }
  } catch {
    // No file (for example in a deployed function): employers simply keep the description they have.
  }
  return out;
}

/** How an employer is named in scripts/data/hidden-employers.json: a hash of its key, never the name. */
export function employerFingerprint(name: string): string {
  return createHash("sha256").update(employerKey(name)).digest("hex");
}

/**
 * Employers that must never become a company: entries where the student typed a person's name (a
 * professor or supervisor) instead of an organisation. The repository is public, so the file holds
 * fingerprints, not the names.
 */
export function hiddenEmployers(): Set<string> {
  try {
    const file = path.join(process.cwd(), "scripts/data/hidden-employers.json");
    return new Set(JSON.parse(fs.readFileSync(file, "utf8")) as string[]);
  } catch {
    return new Set();
  }
}

export async function syncEmployers(
  db: Db,
  descriptions: Map<string, string> = employerDescriptions(),
  hidden: Set<string> = hiddenEmployers(),
): Promise<{ employers: number; memberships: number }> {
  const rows = await db
    .select({ e: summerExperiences })
    .from(summerExperiences)
    .innerJoin(people, eq(people.netid, summerExperiences.netid))
    .where(eq(people.visibility, "listed"))
    .orderBy(desc(summerExperiences.summerYear));

  type Group = { spellings: Map<string, number>; rows: (typeof summerExperiences.$inferSelect)[] };
  const groups = new Map<string, Group>();
  for (const { e } of rows) {
    const key = employerKey(e.employer);
    if (!key || NOT_AN_EMPLOYER.has(key) || hidden.has(employerFingerprint(e.employer))) continue;
    const g: Group = groups.get(key) ?? { spellings: new Map(), rows: [] };
    g.spellings.set(e.employer, (g.spellings.get(e.employer) ?? 0) + 1);
    g.rows.push(e);
    groups.set(key, g);
  }

  const existing = await db.select().from(clubs).where(eq(clubs.kind, "employer"));
  const byKey = new Map(existing.map((c) => [employerKey(c.name), c]));
  const wanted: (typeof memberships.$inferInsert)[] = [];
  for (const [key, g] of groups) {
    const name = [...g.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0].slice(0, 120);
    let org = byKey.get(key);
    if (!org) {
      [org] = await db
        .insert(clubs)
        .values({ slug: await uniqueSlug(db, slugify(name)), name, kind: "employer", status: "active" })
        .returning();
      byKey.set(key, org);
    }
    const description = descriptions.get(key);
    if (description && org.description !== description) {
      await db.update(clubs).set({ description }).where(eq(clubs.id, org.id));
    }
    await addAliases(db, org.id, [...g.spellings.keys()]);
    // One membership per student and employer: the most recent summer (rows are newest first).
    const done = new Set<string>();
    for (const e of g.rows) {
      if (done.has(e.netid)) continue;
      done.add(e.netid);
      wanted.push({
        netid: e.netid,
        clubId: org.id,
        role: "member",
        title: summerTitle(e.kind, e.summerYear),
        startYear: e.summerYear,
        endYear: e.summerYear,
        isCurrent: true,
        status: "claimed", // the student reported it to the career office themselves
        confidence: 0.7,
        source: PEER_LIST_SOURCE,
      });
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(memberships).where(eq(memberships.source, PEER_LIST_SOURCE));
    for (let i = 0; i < wanted.length; i += 500) {
      await tx.insert(memberships).values(wanted.slice(i, i + 500)).onConflictDoNothing();
    }
    // An employer nobody is listed under any more disappears from search and pages.
    const live = [...new Set(wanted.map((w) => w.clubId))];
    const stale = existing.filter((c) => !live.includes(c.id)).map((c) => c.id);
    if (stale.length > 0) await tx.update(clubs).set({ status: "hidden" }).where(inArray(clubs.id, stale));
    if (live.length > 0) {
      await tx.update(clubs).set({ status: "active" }).where(and(inArray(clubs.id, live), eq(clubs.kind, "employer")));
    }
  });
  return { employers: groups.size, memberships: wanted.length };
}

/** Hiding or deleting removes what the peer list said about the person (privacy rules 5 and 12). */
export async function forgetSummerExperiences(db: Pick<Db, "delete">, netid: string): Promise<void> {
  await db.delete(summerExperiences).where(eq(summerExperiences.netid, netid));
  await db.delete(memberships).where(and(eq(memberships.netid, netid), eq(memberships.source, PEER_LIST_SOURCE)));
}
