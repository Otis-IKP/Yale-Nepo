import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, Send } from "lucide-react";
import { EmptyState } from "@/components/app/EmptyState";
import { Page } from "@/components/app/Page";
import { IncomingIntroCard, OutgoingIntroCard } from "@/components/intros/IntroParts";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pageUser } from "@/server/auth/page";
import { listIntros } from "@/server/intros/service";

export const metadata: Metadata = { title: "Intros" };

export default async function IntrosPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const { box: rawBox } = await searchParams;
  const box = rawBox === "outgoing" ? "outgoing" : "incoming";
  const { db, me } = await pageUser(`/intros${box === "outgoing" ? "?box=outgoing" : ""}`);
  const intros = await listIntros(db, me.person.netid, box);

  return (
    <Page title="Intros">
      <nav aria-label="Intro boxes" className="flex h-11 gap-6 border-b border-foreground">
        {(
          [
            ["incoming", "Incoming", "/intros"],
            ["outgoing", "Outgoing", "/intros?box=outgoing"],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={box === key ? "page" : undefined}
            className={cn(
              "relative flex h-full items-center text-[15px] font-semibold focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              box === key
                ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:bg-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-6 grid max-w-3xl gap-3">
        {intros.length === 0 && box === "incoming" ? (
          <EmptyState icon={<Inbox />} title="No one has asked you yet">
            When a friend asks you for an intro through NEPO, it shows up here. You can always say no.
          </EmptyState>
        ) : null}
        {intros.length === 0 && box === "outgoing" ? (
          <EmptyState
            icon={<Send />}
            title="You haven't asked anyone yet"
            action={
              <Link href="/" className={cn(buttonVariants({ size: "tap" }))}>
                Pick a club
              </Link>
            }
          >
            Search for a club, choose a friend who can help, and NEPO drafts the ask.
          </EmptyState>
        ) : null}
        {intros.map((intro) =>
          box === "incoming" ? <IncomingIntroCard key={intro.id} intro={intro} /> : <OutgoingIntroCard key={intro.id} intro={intro} />,
        )}
      </div>
    </Page>
  );
}
