import { publicRoute } from "@/server/api/route";
import { startDemoVisit } from "@/server/auth/demo";
import { getSession } from "@/server/auth/session";

/**
 * Enter the public demo: no sign-in. Creates a throwaway made-up student for this visit and signs the
 * browser in as them. Off unless DEMO_PUBLIC=1; rate limited per caller and overall. The visitor sees
 * only made-up students and is deleted a day later (auth/demo.ts).
 */
export const POST = publicRoute(async ({ req, db }) => {
  const caller = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const { user } = await startDemoVisit(db, caller);
  const session = await getSession();
  session.userId = user.id;
  session.netid = user.netid;
  session.via = "dev";
  session.pendingEmail = undefined;
  session.pendingEmailAt = undefined;
  await session.save();
  return { ok: true, redirect: "/" };
});
