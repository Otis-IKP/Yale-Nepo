import { publicRoute } from "@/server/api/route";
import { getSession } from "@/server/auth/session";
import { env } from "@/server/env";

/** Clear the cookie and go back to the sign-in page. */
async function logout() {
  const session = await getSession();
  session.destroy();
  return Response.redirect(`${env().APP_URL}/login`, 303);
}

// POST only: a GET would let any page sign the visitor out with an image tag.
export const POST = publicRoute(logout);
