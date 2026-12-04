import { z } from "zod";
import { AppError } from "@/lib/errors";
import { parseBody, publicRoute } from "@/server/api/route";
import { confirmNetid, pendingEmail } from "@/server/auth/emailLogin";
import { safeNext } from "@/server/auth/next";
import { getSession } from "@/server/auth/session";

const body = z.object({
  netid: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]{2,16}$/, "A NetID is letters and digits, like abc123."),
  next: z.string().optional(),
});

/**
 * Step 3, first sign-in only: the NetID must belong to the email that was just
 * verified, according to the Yale directory. The email comes from the session
 * cookie, never from the request.
 */
export const POST = publicRoute(async ({ req, db }) => {
  const session = await getSession();
  const email = pendingEmail(session);
  if (!email) throw new AppError("unauthenticated", "Start again with your Yale email.");
  const input = await parseBody(req, body);
  const user = await confirmNetid(db, email, input.netid);
  session.userId = user.id;
  session.netid = user.netid;
  session.via = "email";
  session.pendingEmail = undefined;
  session.pendingEmailAt = undefined;
  await session.save();
  const target = safeNext(input.next);
  return { ok: true, redirect: !user.onboardingDoneAt && target === "/" ? "/onboarding" : target };
});
