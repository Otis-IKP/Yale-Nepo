import { z } from "zod";
import { adminRoute, parseBody } from "@/server/api/route";
import { mergeClub } from "@/server/admin/service";

const body = z.object({ into_id: z.string().uuid() });

/** A club awaiting review is a duplicate: move its members to an existing club and hide it. */
export const POST = adminRoute(async ({ req, db, params }) => mergeClub(db, params.id, (await parseBody(req, body)).into_id));
