import { personMeta } from "@/components/app/PersonAvatar";
import { Sidebar, TabBar } from "@/components/app/TabBar";
import { pageUser } from "@/server/auth/page";
import { friendCounts } from "@/server/friends/service";
import { introCounts } from "@/server/intros/service";
import { displayName } from "@/server/people/service";

/**
 * Authenticated shell. Everything under (app) requires a CAS session
 * (privacy rule 1): without one, `pageUser` redirects to /login.
 * Phones get a bottom tab bar; wide screens get a sidebar.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { db, me } = await pageUser("/");
  const [friends, intros] = await Promise.all([
    friendCounts(db, me.person.netid),
    introCounts(db, me.person.netid),
  ]);
  const badges = { friends: friends.pending_requests, intros: intros.inbox };
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar badges={badges} name={displayName(me.person)} meta={personMeta(me.person)} />
      <div className="min-w-0 flex-1 pb-[calc(61px+env(safe-area-inset-bottom,0px))] lg:pb-0">
        <main className="mx-auto w-full max-w-[560px] lg:max-w-[1120px]">{children}</main>
      </div>
      <TabBar badges={badges} />
    </div>
  );
}
