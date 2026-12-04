import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Page, SectionTitle } from "@/components/app/Page";
import { PersonAvatar } from "@/components/app/PersonAvatar";
import { ClubSearch } from "@/components/home/ClubSearch";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pageUser } from "@/server/auth/page";
import { friendCounts } from "@/server/friends/service";
import { listIntros } from "@/server/intros/service";
import { recentSearches } from "@/server/paths/service";
import { displayFirstName } from "@/server/people/service";

export default async function Home() {
  const { db, me } = await pageUser("/");
  const netid = me.person.netid;
  const [friends, recent, incoming] = await Promise.all([
    friendCounts(db, netid),
    recentSearches(db, netid),
    listIntros(db, netid, "incoming"),
  ]);
  const waiting = incoming.filter((i) => i.status === "sent");

  return (
    <Page kicker={`Hi ${displayFirstName(me.person)}`} title="Which club or company are you aiming for?">
      <div className="max-w-3xl">
        <ClubSearch />
      </div>

      {!me.user.onboardingDoneAt ? (
        <Link
          href="/onboarding"
          className="mt-8 flex min-h-16 max-w-3xl items-center gap-3 rounded-2xl bg-band px-5 py-4 hover:bg-band-hover"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Finish setting up</span>
            <span className="block text-sm text-muted-foreground">Add your clubs and a few friends.</span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden />
        </Link>
      ) : null}

      <div className="grid gap-x-12 lg:grid-cols-2">
        <section aria-labelledby="recent">
          <SectionTitle className="mt-12">
            <span id="recent">Recent searches</span>
          </SectionTitle>
          {recent.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">Nothing yet. Search for a club or a company above to see who can help.</p>
          ) : (
            <ul className="divide-y border-b">
              {recent.map((s) => (
                <li key={s.search_id}>
                  <Link href={`/paths/${s.search_id}`} className="group flex min-h-16 items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold group-hover:text-brand">{s.club.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {s.result_count === 0 ? "No path yet" : `${s.result_count} ${s.result_count === 1 ? "path" : "paths"}`}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Waiting on you">
          {waiting.length > 0 ? (
            <>
              <h2 className="mt-12 pb-3 text-[15px] font-semibold">
                Waiting on you <span className="font-mono text-xs font-normal text-brand">{waiting.length}</span>
              </h2>
              <ul className="grid gap-3">
                {waiting.map((i) => (
                  <li key={i.id} className="rounded-2xl bg-band p-5">
                    <div className="flex items-center gap-3">
                      <PersonAvatar person={i.requester} />
                      <p className="min-w-0 flex-1 leading-snug">
                        <span className="font-semibold">{i.requester.name}</span> is asking for an intro
                        <span className="block text-sm text-muted-foreground">{i.club.short_name ?? i.club.name}</span>
                      </p>
                    </div>
                    <Link href={`/intros/${i.id}`} className={cn(buttonVariants({ size: "tap" }), "mt-4")}>
                      Read and answer
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {friends.friends < 5 ? (
            <div className={cn("rounded-2xl bg-band p-5", waiting.length > 0 ? "mt-3" : "mt-12")}>
              <div className="font-semibold">
                {friends.friends === 0
                  ? "Add friends to find a way in"
                  : `You have ${friends.friends} ${friends.friends === 1 ? "friend" : "friends"} on NEPO`}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                NEPO can only route you through people you&apos;ve added. Five or more gives it something to work with.
              </p>
              <Link href="/friends?tab=find" className={cn(buttonVariants({ variant: "outline", size: "tap" }), "mt-4")}>
                Find friends
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </Page>
  );
}
