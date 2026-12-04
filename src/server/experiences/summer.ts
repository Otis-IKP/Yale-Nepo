import { and, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { summerExperiences } from "@/server/db/schema";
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

export type ImportStats = {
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
  return stats;
}

/** Hiding or deleting removes what the peer list said about the person (privacy rules 5 and 12). */
export async function forgetSummerExperiences(db: Pick<Db, "delete">, netid: string): Promise<void> {
  await db.delete(summerExperiences).where(eq(summerExperiences.netid, netid));
}
