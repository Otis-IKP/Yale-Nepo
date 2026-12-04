import { crawlAllClubs } from "@/server/admin/service";
import { migrateDb, type Db } from "@/server/db/client";
import { syncDirectory } from "@/server/yalies/sync";
import { syncEmployers } from "@/server/experiences/summer";
import { purgeDemoWorld, seedDemoWorld } from "./demoWorld";
import { purgeDemo, seed, seedClubs } from "./seed";

/**
 * Maintenance tasks behind the pnpm scripts. They live here, not in scripts/,
 * so the dev server can run them too: with the embedded database only one
 * process can have it open, so while `pnpm dev` is running the scripts ask
 * the dev server to run the task (POST /api/internal/dev/task).
 */
export const tasks = {
  migrate: async () => {
    await migrateDb();
    return { migrated: true };
  },
  seed: (db: Db) => seed(db),
  /** Clubs only, with no demo people. This is the one to run against production. */
  "seed-clubs": async (db: Db) => ({ clubs: (await seedClubs(db)).size }),
  /** Rebuilds the employer organisations and internship links from summer_experiences. */
  "sync-employers": (db: Db) => syncEmployers(db),
  "seed-purge": (db: Db) => purgeDemo(db),
  /** The public demo's made-up student body (about 6,000 students); replaces any earlier one. */
  "seed-world": (db: Db) => seedDemoWorld(db),
  "seed-world-purge": (db: Db) => purgeDemoWorld(db),
  "sync-directory": (db: Db) => syncDirectory(db, { log: (m) => console.log(`[sync] ${m}`) }),
  "crawl-clubs": (db: Db, args?: { force?: boolean }) => crawlAllClubs(db, Boolean(args?.force)),
} satisfies Record<string, (db: Db, args?: { force?: boolean }) => Promise<unknown>>;

export type TaskName = keyof typeof tasks;

export function isTaskName(name: string): name is TaskName {
  return name in tasks;
}
