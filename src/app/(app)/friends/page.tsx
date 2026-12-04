import type { Metadata } from "next";
import { Page } from "@/components/app/Page";
import { FriendsTabs } from "@/components/friends/FriendsTabs";
import { pageUser } from "@/server/auth/page";
import { listFriends } from "@/server/friends/service";

export const metadata: Metadata = { title: "Friends" };

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { db, me } = await pageUser("/friends");
  const { tab } = await searchParams;
  const { friends, incoming, outgoing } = await listFriends(db, me.viewer);
  const initialTab =
    tab === "find" || tab === "requests" || tab === "friends" ? tab : incoming.length > 0 ? "requests" : "friends";
  return (
    <Page title="Friends" subtitle="Only you can see who you've added.">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <FriendsTabs
            myNetid={me.person.netid}
            friends={friends}
            incoming={incoming}
            outgoing={outgoing}
            initialTab={initialTab}
          />
        </div>
        <aside aria-label="How friends work" className="hidden lg:block">
          <p className="pb-3 font-mono text-xs text-muted-foreground">How friends work</p>
          <ul className="divide-y border-y border-t-foreground text-[15px] leading-relaxed">
            <li className="py-3.5">
              <strong className="font-semibold">Paths start here.</strong>{" "}
              <span className="text-muted-foreground">NEPO only finds ways in through people on this list.</span>
            </li>
            <li className="py-3.5">
              <strong className="font-semibold">Requests wait for a yes.</strong>{" "}
              <span className="text-muted-foreground">A friendship stays pending until they accept.</span>
            </li>
            <li className="py-3.5">
              <strong className="font-semibold">Not on NEPO yet?</strong>{" "}
              <span className="text-muted-foreground">Add them anyway. You get an invite link to send yourself.</span>
            </li>
          </ul>
        </aside>
      </div>
    </Page>
  );
}
