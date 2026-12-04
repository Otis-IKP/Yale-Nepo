import { and, eq, isNotNull, ne } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { clubs, friendships, membershipEvidence, memberships, people, users } from "@/server/db/schema";
import { employerKey, summerTitle } from "@/server/experiences/summer";
import { purgePeople, seed } from "./seed";

/**
 * The demo world: NEPO as it would look if all of Yale College used it. Every student is made up
 * (`is_demo`, `directory_source = 'demo_world'`, NetIDs `demo_s00001`…), so real viewers never see
 * them and demo viewers see nobody else (privacy/visibility.ts). Each has an account, a few clubs,
 * perhaps a summer at one of the companies, and two or three dozen friends.
 *
 * Built from a fixed seed, so every run gives the same world; re-running replaces the previous one.
 */

export const DEMO_WORLD_SOURCE = "demo_world";
const NETID_PREFIX = "demo_s";

const FIRST = [
  "Aaliyah", "Abel", "Ada", "Adrian", "Aisha", "Alex", "Alice", "Amara", "Amir", "Ana", "Andre", "Anika", "Anna", "Arjun", "Asher", "Ava",
  "Beatriz", "Ben", "Bianca", "Blake", "Callum", "Camila", "Carlos", "Carmen", "Celia", "Chloe", "Clara", "Cole", "Daniel", "Daria", "David",
  "Deja", "Diego", "Dylan", "Eli", "Elena", "Elise", "Emeka", "Emma", "Ethan", "Eva", "Ezra", "Fatima", "Felix", "Finn", "Freya", "Gabriela",
  "Grace", "Hailey", "Hamza", "Hannah", "Haruto", "Henry", "Ines", "Imani", "Isaac", "Isla", "Ivan", "Jack", "Jade", "Jamal", "James", "Jasmine",
  "Javier", "Jia", "Jonah", "Jun", "Kai", "Kamala", "Karim", "Kate", "Kenji", "Kiara", "Laila", "Lars", "Lena", "Leo", "Liam", "Lila", "Lin",
  "Lucas", "Lucia", "Luke", "Maddie", "Malik", "Marco", "Maria", "Mateo", "Max", "Mei", "Mia", "Micah", "Mila", "Minh", "Mira", "Musa", "Nadia",
  "Naomi", "Nate", "Nia", "Nico", "Nina", "Noah", "Noor", "Olivia", "Omar", "Oscar", "Owen", "Paloma", "Parker", "Paul", "Penny", "Rafael",
  "Rania", "Ravi", "Reid", "Rhea", "Rosa", "Ruby", "Ryan", "Sadie", "Sana", "Santiago", "Sara", "Sean", "Selin", "Seo-yeon", "Shira", "Sofia",
  "Soren", "Stella", "Tariq", "Tess", "Theo", "Tomas", "Uma", "Valentina", "Vikram", "Violet", "Wei", "Will", "Xavier", "Yasmin", "Yuki", "Zara", "Zane",
];
const LAST = [
  "Abara", "Acosta", "Adeyemi", "Ahmed", "Alvarez", "Andersen", "Aoki", "Bailey", "Banerjee", "Baptiste", "Barros", "Becker", "Bell", "Bianchi",
  "Blackwood", "Boateng", "Bose", "Brennan", "Calder", "Campos", "Castillo", "Chaudhry", "Cho", "Cohen", "Cruz", "Dalton", "Das", "Delgado",
  "Diaz", "Dubois", "Duarte", "Eastman", "Ellis", "Eze", "Farah", "Ferrari", "Flores", "Fong", "Foster", "Gallo", "Garcia", "Ghosh", "Goldberg",
  "Gomez", "Grant", "Gupta", "Haddad", "Hale", "Han", "Hartley", "Hassan", "Hayes", "Herrera", "Ho", "Holm", "Huang", "Ibrahim", "Iyer", "Jensen",
  "Joshi", "Kang", "Kaplan", "Kaur", "Keller", "Khalil", "Kimura", "Kovac", "Kumar", "Lam", "Larsen", "Levy", "Lim", "Lindgren", "Liu", "Lopez",
  "Mahmoud", "Marin", "Martins", "Mbeki", "Mehta", "Mendes", "Meyer", "Molina", "Moreau", "Mori", "Nair", "Nakamura", "Navarro", "Ng", "Nowak",
  "Obi", "Okafor", "Okonkwo", "Olsen", "Ortega", "Osei", "Pak", "Palmer", "Pereira", "Petrov", "Pham", "Pillai", "Quinn", "Rahman", "Ramos",
  "Rao", "Reyes", "Rivera", "Romano", "Rosen", "Saito", "Salazar", "Sandoval", "Santos", "Schmidt", "Shah", "Silva", "Singh", "Soto", "Stone",
  "Suzuki", "Tanaka", "Thapa", "Torres", "Tran", "Vega", "Verma", "Volkov", "Walsh", "Wang", "Watanabe", "Weiss", "Wolfe", "Xu", "Yamada",
  "Yilmaz", "Yoon", "Zaman", "Zhou", "Zimmer",
];
const COLLEGES = [
  "Benjamin Franklin", "Berkeley", "Branford", "Davenport", "Ezra Stiles", "Grace Hopper", "Jonathan Edwards", "Morse", "Pauli Murray",
  "Pierson", "Saybrook", "Silliman", "Timothy Dwight", "Trumbull",
];
const YEARS = [2027, 2028, 2029, 2030];

/** Typical size of a club in each category, as [smallest, largest]. */
const CLUB_SIZE: Record<string, [number, number]> = {
  publication: [50, 160],
  politics: [50, 170],
  finance: [40, 100],
  consulting: [40, 80],
  tech: [35, 130],
  arts: [25, 80],
  cultural: [40, 150],
  service: [30, 100],
  sports: [30, 70],
  other: [25, 80],
};
const BOARD_TITLES: Record<string, string[]> = {
  publication: ["Editor in Chief", "Managing Editor", "Publisher", "Features Editor", "Design Editor"],
  finance: ["President", "Chief Investment Officer", "Head of Recruitment", "Treasurer"],
  consulting: ["President", "Managing Director", "Head of Recruitment", "Director of Projects"],
  arts: ["President", "Artistic Director", "Producer", "Business Manager"],
  default: ["President", "Vice President", "Treasurer", "Secretary", "Events Director"],
};
const MEMBER_TITLES: Record<string, string[]> = {
  publication: ["Staff Writer", "Editor", "Photographer"],
  finance: ["Analyst", "Senior Analyst"],
  consulting: ["Consultant", "Project Lead"],
  tech: ["Developer", "Designer"],
};

/** Employers a student body sends many people to; they get a visible crowd, the rest one or two each. */
const WELL_KNOWN = [
  "goldman sachs", "morgan stanley", "jpmorgan", "j p morgan", "mckinsey", "bain", "boston consulting group", "google", "amazon", "microsoft",
  "meta", "apple", "citadel", "jane street", "blackstone", "deloitte", "bank of america", "citi", "evercore", "lazard", "nvidia",
  "yale school of medicine", "yale new haven hospital", "national institutes of health", "world bank", "new york times",
];

/** Small deterministic generator (mulberry32), so the same seed always builds the same world. */
function rng(seedValue: number) {
  let a = seedValue >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)];
  return { next, int, pick };
}

async function insertInChunks<T>(rows: T[], size: number, run: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await run(rows.slice(i, i + size));
}

export type DemoWorldStats = { students: number; club_memberships: number; internships: number; friendships: number };

export async function seedDemoWorld(db: Db, opts: { students?: number } = {}): Promise<DemoWorldStats> {
  const total = opts.students ?? 6000;
  const r = rng(20261204);

  // The scripted demo students (Maya, Jordan, Priya, Sam) and the club list come first.
  await seed(db);

  // Replace any earlier world.
  const old = await db.select({ netid: people.netid }).from(people).where(eq(people.directorySource, DEMO_WORLD_SOURCE));
  await insertInChunks(old.map((o) => o.netid), 500, (chunk) => purgePeople(db, chunk));

  // 1. Students, each with an account.
  type Student = { netid: string; first: string; last: string; college: string; year: number; clubs: number; degree: number };
  const students: Student[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < total; i++) {
    let first = r.pick(FIRST);
    let last = r.pick(LAST);
    while (taken.has(`${first} ${last}`)) {
      first = r.pick(FIRST);
      last = r.pick(LAST);
    }
    taken.add(`${first} ${last}`);
    students.push({
      netid: `${NETID_PREFIX}${String(i + 1).padStart(5, "0")}`,
      first,
      last,
      college: r.pick(COLLEGES),
      year: r.pick(YEARS),
      clubs: 0,
      degree: 0,
    });
  }
  await insertInChunks(students, 1000, (chunk) =>
    db.insert(people).values(
      chunk.map((s) => ({
        netid: s.netid,
        firstName: s.first,
        lastName: s.last,
        college: s.college,
        year: s.year,
        school: "Yale College",
        schoolCode: "YC",
        directorySource: DEMO_WORLD_SOURCE,
        isDemo: true,
      })),
    ),
  );
  await insertInChunks(students, 2000, (chunk) =>
    db.insert(users).values(chunk.map((s) => ({ netid: s.netid, onboardingDoneAt: new Date() }))),
  );

  // 2. Clubs: each fills to a size typical of its kind, with a board drawn from the older years.
  const clubRows = await db.select().from(clubs).where(and(eq(clubs.kind, "club"), eq(clubs.status, "active")));
  clubRows.sort((a, b) => a.slug.localeCompare(b.slug));
  type NewMembership = typeof memberships.$inferInsert;
  const clubMemberships: NewMembership[] = [];
  const membersOf = new Map<string, number[]>();
  for (const club of clubRows) {
    const [lo, hi] = CLUB_SIZE[club.category ?? "other"] ?? CLUB_SIZE.other;
    // Sizes shrink for a smaller world (tests) and for a longer club list, so every club still gets
    // members and a student ends up in about three clubs.
    const size = Math.max(6, Math.round(r.int(lo, hi) * Math.min(1, total / 6000) * Math.min(1, 260 / clubRows.length)));
    const chosen = new Set<number>();
    for (let tries = 0; chosen.size < size && tries < size * 20; tries++) {
      const i = r.int(0, total - 1);
      if (students[i].clubs >= 5 || chosen.has(i)) continue;
      chosen.add(i);
      students[i].clubs++;
    }
    const list = [...chosen];
    membersOf.set(club.id, list);
    const boardTitles = BOARD_TITLES[club.category ?? ""] ?? BOARD_TITLES.default;
    const memberTitles = MEMBER_TITLES[club.category ?? ""] ?? [];
    const seniors = list.filter((i) => students[i].year <= 2028);
    const board = new Map<number, string>();
    for (let b = 0; b < boardTitles.length && b < seniors.length; b++) board.set(seniors[b], boardTitles[b]);
    for (const i of list) {
      const roll = r.next();
      const status = roll < 0.7 ? "verified" : roll < 0.82 ? "likely" : "claimed";
      const title = board.get(i) ?? (memberTitles.length > 0 && r.next() < 0.6 ? r.pick(memberTitles) : null);
      clubMemberships.push({
        netid: students[i].netid,
        clubId: club.id,
        role: board.has(i) ? "board" : "member",
        title,
        isCurrent: true,
        status,
        confidence: status === "verified" ? 1 : status === "likely" ? 0.8 : 0.7,
        source: status === "claimed" ? "self_report" : "seed",
      });
    }
  }
  const slugOf = new Map(clubRows.map((c) => [c.id, c.slug]));
  await insertInChunks(clubMemberships, 2000, async (chunk) => {
    const inserted = await db
      .insert(memberships)
      .values(chunk)
      .returning({ id: memberships.id, clubId: memberships.clubId, status: memberships.status, title: memberships.title });
    const evidence = inserted
      .filter((m) => m.status !== "claimed")
      .map((m) => ({
        membershipId: m.id,
        url: `https://example.com/demo/${slugOf.get(m.clubId)}/team`,
        quote: `${m.title ?? "Member"} (demo roster entry)`,
        sourceType: m.status === "verified" ? "club_site" : "linkedin",
      }));
    if (evidence.length > 0) await db.insert(membershipEvidence).values(evidence);
  });

  // 3. Summers: about half of the three older years spent one at a company NEPO already knows.
  const employers = await db
    .select()
    .from(clubs)
    .where(and(eq(clubs.kind, "employer"), eq(clubs.status, "active"), isNotNull(clubs.description)));
  employers.sort((a, b) => a.slug.localeCompare(b.slug));
  const internships: NewMembership[] = [];
  if (employers.length > 0) {
    const weights = employers.map((e) => {
      const key = employerKey(e.name);
      return WELL_KNOWN.some((w) => key === w || key.startsWith(`${w} `)) ? 30 : 1;
    });
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const pickEmployer = () => {
      let x = r.next() * weightSum;
      for (let i = 0; i < employers.length; i++) {
        x -= weights[i];
        if (x <= 0) return employers[i];
      }
      return employers[employers.length - 1];
    };
    for (const s of students) {
      if (s.year === 2030 || r.next() > 0.5) continue;
      const year = s.year === 2029 ? 2026 : r.pick([2025, 2026]);
      internships.push({
        netid: s.netid,
        clubId: pickEmployer().id,
        role: "member",
        title: summerTitle("Internship", year),
        startYear: year,
        endYear: year,
        isCurrent: true,
        status: "claimed",
        confidence: 0.7,
        source: "seed",
      });
    }
    await insertInChunks(internships, 2000, (chunk) => db.insert(memberships).values(chunk));
  }

  // 4. Friendships: mostly within a college, a class year or a shared club, a few at random.
  const byCollege = new Map<string, number[]>();
  const byYear = new Map<number, number[]>();
  students.forEach((s, i) => {
    byCollege.set(s.college, [...(byCollege.get(s.college) ?? []), i]);
    byYear.set(s.year, [...(byYear.get(s.year) ?? []), i]);
  });
  const clubsOf: number[][][] = students.map(() => []);
  for (const list of membersOf.values()) for (const i of list) clubsOf[i].push(list);
  const pairs = new Set<string>();
  const edges: [number, number][] = [];
  const link = (a: number, b: number) => {
    if (a === b || students[a].degree >= 60 || students[b].degree >= 60) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (pairs.has(key)) return;
    pairs.add(key);
    students[a].degree++;
    students[b].degree++;
    edges.push(a < b ? [a, b] : [b, a]);
  };
  for (let i = 0; i < total; i++) {
    const want = r.int(18, 36);
    for (let tries = 0; students[i].degree < want && tries < 120; tries++) {
      const roll = r.next();
      const pool =
        roll < 0.4
          ? byCollege.get(students[i].college)!
          : roll < 0.62
            ? byYear.get(students[i].year)!
            : roll < 0.87 && clubsOf[i].length > 0
              ? r.pick(clubsOf[i])
              : null;
      link(i, pool ? r.pick(pool) : r.int(0, total - 1));
    }
  }
  const now = new Date();
  const friendRows: (typeof friendships.$inferInsert)[] = edges.map(([a, b]) => ({
    requesterNetid: students[a].netid,
    addresseeNetid: students[b].netid,
    status: "accepted",
    respondedAt: now,
  }));

  // The scripted students join the crowd: Maya gets a full friend list, the others a dozen each.
  const core: [string, number][] = [
    ["demo_maya", 45],
    ["demo_jordan", 20],
    ["demo_priya", 20],
    ["demo_sam", 20],
  ];
  const coreRows = await db.select().from(people).where(and(eq(people.isDemo, true), ne(people.directorySource, DEMO_WORLD_SOURCE)));
  for (const [netid, count] of core) {
    const me = coreRows.find((p) => p.netid === netid);
    if (!me) continue;
    const near = students.map((s, i) => ({ s, i })).filter(({ s }) => s.college === me.college || s.year === me.year);
    const chosen = new Set<number>();
    for (let tries = 0; chosen.size < count && tries < count * 30; tries++) {
      chosen.add(r.next() < 0.6 && near.length > 0 ? r.pick(near).i : r.int(0, total - 1));
    }
    for (const i of chosen) {
      friendRows.push({ requesterNetid: netid, addresseeNetid: students[i].netid, status: "accepted", respondedAt: now });
    }
  }
  await insertInChunks(friendRows, 5000, (chunk) => db.insert(friendships).values(chunk).onConflictDoNothing());

  return {
    students: total,
    club_memberships: clubMemberships.length,
    internships: internships.length,
    friendships: friendRows.length,
  };
}

/** Remove the world's students. The scripted demo students and the clubs stay. */
export async function purgeDemoWorld(db: Db): Promise<{ people: number }> {
  const rows = await db.select({ netid: people.netid }).from(people).where(eq(people.directorySource, DEMO_WORLD_SOURCE));
  await insertInChunks(rows.map((o) => o.netid), 500, (chunk) => purgePeople(db, chunk));
  return { people: rows.length };
}
