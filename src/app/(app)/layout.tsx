import { Sidebar, TabBar } from "@/components/app/TabBar";
import { pageUser } from "@/server/auth/page";
import { friendCounts } from "@/server/friends/service";
import { introCounts } from "@/server/intros/service";

/**
 * Authenticated shell. Everything under (app) requires a session
 * (privacy rule 1): without one, `pageUser` redirects to /login.
 * Phones get a bottom tab bar; wide screens get a sidebar.
 */
/** Shown to every demo account, so nobody mistakes the made-up students for real ones. */
function DemoBanner() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-band px-5 py-2 text-center text-xs text-muted-foreground">
      <span>
        <span className="font-mono text-foreground">Demo</span> · every student here is made up
      </span>
      <form action="/api/auth/logout" method="post">
        <button type="submit" className="underline underline-offset-4 hover:text-foreground">
          Leave the demo
        </button>
      </form>
    </div>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { db, me } = await pageUser("/");
  const [friends, intros] = await Promise.all([
    friendCounts(db, me.person.netid),
    introCounts(db, me.person.netid),
  ]);
  const badges = { friends: friends.pending_requests, intros: intros.inbox };
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar badges={badges} />
      <div className="min-w-0 flex-1 pb-[calc(61px+env(safe-area-inset-bottom,0px))] lg:pb-0">
        {me.person.isDemo ? <DemoBanner /> : null}
        <main className="mx-auto w-full max-w-[560px] lg:max-w-[1120px]">{children}</main>
      </div>
      <TabBar badges={badges} />
    </div>
  );
}
