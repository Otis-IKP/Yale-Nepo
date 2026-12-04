import { appRoute } from "@/server/api/route";
import { listClubs } from "@/server/clubs/service";

/** `kind=employer` lists companies, `kind=any` both; anything else is clubs only. */
const kindOf = (v: string | null) => (v === "employer" || v === "any" ? v : "club");

export const GET = appRoute(async ({ db, me, url }) => ({
  clubs: await listClubs(db, me.viewer, {
    q: url.searchParams.get("q")?.slice(0, 80) ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    kind: kindOf(url.searchParams.get("kind")),
    limit: url.searchParams.get("q") ? 50 : undefined,
  }),
}));
