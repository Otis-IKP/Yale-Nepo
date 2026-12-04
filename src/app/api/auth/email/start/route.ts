import { z } from "zod";
import { parseBody, publicRoute } from "@/server/api/route";
import { startEmailLogin } from "@/server/auth/emailLogin";

const body = z.object({ email: z.string().trim().max(120) });

/** Step 1: email a 6-digit code to an @yale.edu address. Any other address is refused. */
export const POST = publicRoute(async ({ req, db }) => {
  const { email } = await parseBody(req, body);
  const caller = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  await startEmailLogin(db, email, caller);
  return { ok: true };
});
