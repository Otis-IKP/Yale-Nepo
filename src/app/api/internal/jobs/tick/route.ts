import { cronRoute } from "@/server/api/route";
import { sweepRateLimits } from "@/lib/rateLimit";
import { purgeOldDemoVisits } from "@/server/auth/demo";
import type { Db } from "@/server/db/client";
import { drainJobs } from "@/server/jobs/run";

export const maxDuration = 300;

/** Drains up to 5 jobs. Trigger from a cron every minute with `Authorization: Bearer {CRON_SECRET}`. */
export const POST = cronRoute(async ({ db }) => tick(db));

/** Vercel Cron calls with GET and the same bearer secret. */
export const GET = cronRoute(async ({ db }) => tick(db));

/** Jobs first, then housekeeping: expired rate-limit counters and day-old visitors to the public demo. */
async function tick(db: Db) {
  const stats = await drainJobs(db, 5);
  await sweepRateLimits(db);
  await purgeOldDemoVisits(db);
  return stats;
}
