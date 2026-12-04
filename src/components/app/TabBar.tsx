"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavBadges = { friends: number; intros: number };

const TABS = [
  { href: "/", label: "Home", match: (p: string) => p === "/" || p.startsWith("/paths") },
  { href: "/friends", label: "Friends", match: (p: string) => p.startsWith("/friends") },
  { href: "/clubs", label: "Clubs", match: (p: string) => p.startsWith("/clubs") },
  { href: "/intros", label: "Intros", match: (p: string) => p.startsWith("/intros") || p.startsWith("/i/") },
  { href: "/me", label: "Me", match: (p: string) => p.startsWith("/me") || p.startsWith("/admin") },
] as const;

function count(href: string, badges: NavBadges): number {
  return href === "/friends" ? badges.friends : href === "/intros" ? badges.intros : 0;
}

function Count({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="font-mono text-[11px] font-normal text-brand">
      {n > 9 ? "9+" : n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/** The wordmark: lowercase "nepo" and the accent dot. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-display text-[22px] font-bold tracking-[-0.03em]", className)}>
      nepo
      <span className="size-1.5 rounded-full bg-brand" aria-hidden />
    </span>
  );
}

/** Phone navigation: five text tabs; the current one is bold with an accent dot under it. */
export function TabBar({ badges }: { badges: NavBadges }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-safe backdrop-blur supports-backdrop-filter:bg-background/85 lg:hidden"
    >
      <ul className="mx-auto flex max-w-[560px]">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[60px] flex-col items-center justify-center gap-1.5 text-[13px]",
                  active ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="flex items-baseline gap-1">
                  {tab.label}
                  <Count n={count(tab.href, badges)} />
                </span>
                <span className={cn("size-[5px] rounded-full", active ? "bg-brand" : "bg-transparent")} aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Wide-screen navigation: a quiet text list down the left, with who is signed in at the bottom. */
export function Sidebar({ badges, name, meta }: { badges: NavBadges; name: string; meta: string }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-10 border-r px-6 py-7 lg:flex">
      <Link href="/" aria-label="NEPO home" className="w-fit rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <Wordmark />
      </Link>
      <nav aria-label="Main">
        <ul className="grid gap-0.5 text-base">
          {TABS.map((tab) => {
            const active = tab.match(pathname);
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center gap-2.5 rounded-lg pr-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active ? "font-semibold text-foreground" : "pl-4 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? <span className="size-1.5 rounded-full bg-brand" aria-hidden /> : null}
                  {tab.label}
                  <span className="ml-auto">
                    <Count n={count(tab.href, badges)} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="mt-auto text-sm leading-snug">
        <span className="block font-semibold">{name}</span>
        {meta ? <span className="text-muted-foreground">{meta}</span> : null}
      </p>
    </aside>
  );
}
