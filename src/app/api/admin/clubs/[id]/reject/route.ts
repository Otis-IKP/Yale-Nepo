import { adminRoute } from "@/server/api/route";
import { rejectClub } from "@/server/admin/service";

/** A club awaiting review does not exist: hide it and drop the memberships claimed in it. */
export const POST = adminRoute(async ({ db, params }) => rejectClub(db, params.id));
