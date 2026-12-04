import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { EmptyState } from "@/components/app/EmptyState";
import { Page } from "@/components/app/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { pageUser } from "@/server/auth/page";
import { CLUB_CATEGORIES, listClubs } from "@/server/clubs/service";

export const metadata: Metadata = { title: "Clubs" };

export default async function ClubsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; kind?: string }> }) {
  const params = await searchParams;
  const { db, me } = await pageUser("/clubs");
  const q = params.q?.trim().slice(0, 80) || undefined;
  const employers = params.kind === "employer";
  const category =
    !employers && (CLUB_CATEGORIES as readonly string[]).includes(params.category ?? "") ? params.category : undefined;
  const clubs = await listClubs(db, me.viewer, { q, category, kind: employers ? "employer" : "club", limit: employers ? 1000 : undefined });
  const noun = employers ? "companies" : "clubs";
  const href = (cat?: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (cat) sp.set("category", cat);
    const s = sp.toString();
    return s ? `/clubs?${s}` : "/clubs";
  };

  return (
    <Page title={employers ? "Companies" : "Clubs"}>
      <nav aria-label="Clubs or companies" className="mb-5 flex h-11 gap-6 border-b border-foreground">
        {[
          { label: "Clubs", to: "/clubs", on: !employers },
          { label: "Companies", to: "/clubs?kind=employer", on: employers },
        ].map((t) => (
          <Link
            key={t.label}
            href={t.to}
            aria-current={t.on ? "page" : undefined}
            className={cn(
              "relative flex h-full items-center text-[15px] font-semibold focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              t.on
                ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:bg-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {employers ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Places Yale students spent a summer, from the career office&apos;s peer list. Open one to see who was there.
        </p>
      ) : null}
      <form action="/clubs" role="search" className="flex max-w-xl gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" name="q" defaultValue={q ?? ""} aria-label={`Search ${noun}`} placeholder={`Search ${noun}`} className="rounded-full pl-10" />
        </div>
        {category ? <input type="hidden" name="category" value={category} /> : null}
        {employers ? <input type="hidden" name="kind" value="employer" /> : null}
        <Button type="submit" size="tap" variant="outline">
          Search
        </Button>
      </form>

      <nav aria-label="Categories" className={cn("-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex-wrap lg:px-0", employers && "hidden")}>
        {[undefined, ...CLUB_CATEGORIES].map((cat) => {
          const active = cat === category;
          return (
            <Link
              key={cat ?? "all"}
              href={href(cat)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex h-10 shrink-0 items-center rounded-full border px-4 text-sm capitalize",
                active ? "border-foreground bg-foreground text-background" : "border-input text-foreground hover:bg-band",
              )}
            >
              {cat ?? "All"}
            </Link>
          );
        })}
      </nav>

      {clubs.length === 0 ? (
        employers ? (
          <EmptyState title="No companies match" className="mt-4" action={<Link href="/clubs?kind=employer" className="font-medium underline underline-offset-4 hover:text-brand">Show all companies</Link>}>
            Only places on the career office&apos;s summer peer list appear here. Try a shorter name.
          </EmptyState>
        ) : (
          <EmptyState title="No clubs match" className="mt-4" action={<Link href="/clubs" className="font-medium underline underline-offset-4 hover:text-brand">Show all clubs</Link>}>
            Try the full name or initials. If you&apos;re in a club that isn&apos;t listed, add it from Me. It shows here for everyone once NEPO has checked that it exists.
          </EmptyState>
        )
      ) : (
        <ul className="mt-6 divide-y border-y border-t-foreground">
          {clubs.map((c) => (
            <li key={c.id}>
              <Link href={`/clubs/${c.slug}`} className="group flex min-h-16 items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold group-hover:text-brand">{c.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {employers
                      ? `${c.member_count} Yale ${c.member_count === 1 ? "student" : "students"}`
                      : [c.short_name !== c.name ? c.short_name : null, c.category, `${c.member_count} known ${c.member_count === 1 ? "member" : "members"}`]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
