import { z } from "zod";
import { parseBody, publicRoute } from "@/server/api/route";
import { verifyEmailCode } from "@/server/auth/emailLogin";
import { safeNext } from "@/server/auth/next";
import { getSession } from "@/server/auth/session";

const body = z.object({
  email: z.string().trim().max(120),
  code: z.string().trim().regex(/^\d{6}$/, "The code is six digits."),
  next: z.string().optional(),
});

/**
 * Step 2: check the code. Someone who has signed in before is signed in now.
 * A first-time address is remembered in the session cookie and still has to
 * confirm a NetID (step 3) before anything is open to them.
 */
export const POST = publicRoute(async ({ req, db }) => {
  const input = await parseBody(req, body);
  const { email, user } = await verifyEmailCode(db, input.email, input.code);
  const session = await getSession();
  if (!user) {
    session.userId = undefined;
    session.netid = undefined;
    session.pendingEmail = email;
    session.pendingEmailAt = Date.now();
    await session.save();
    return { ok: true, needs_netid: true };
  }
  session.userId = user.id;
  session.netid = user.netid;
  session.via = "email";
  session.pendingEmail = undefined;
  session.pendingEmailAt = undefined;
  await session.save();
  const target = safeNext(input.next);
  return { ok: true, needs_netid: false, redirect: !user.onboardingDoneAt && target === "/" ? "/onboarding" : target };
});
