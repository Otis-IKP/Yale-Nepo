import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Page, SectionTitle } from "@/components/app/Page";
import { PersonAvatar, personMeta } from "@/components/app/PersonAvatar";
import { DeleteAccount } from "@/components/me/DeleteAccount";
import { LinkedinAndClubs } from "@/components/me/LinkedinAndClubs";
import { ProfileForm } from "@/components/me/ProfileForm";
import { SettingsToggles } from "@/components/me/SettingsToggles";
import { ThemeSwitch } from "@/components/me/ThemeSwitch";
import { Button } from "@/components/ui/button";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import { countUnreviewedClubs } from "@/server/admin/service";
import { pageUser } from "@/server/auth/page";
import { linkedinStatus } from "@/server/linkedin/service";
import { getMe } from "@/server/me/service";
import { listMyMemberships } from "@/server/memberships/service";

export const metadata: Metadata = { title: "Me" };

export default async function MePage() {
  const { db, me } = await pageUser("/me");
  const [profile, memberships, linkedin] = await Promise.all([
    getMe(db, me),
    listMyMemberships(db, me.person.netid),
    linkedinStatus(db, me.user),
  ]);
  const toCheck = me.isAdmin ? await countUnreviewedClubs(db) : 0;
  const meta = personMeta(profile.user);
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <Page>
      <header className="flex items-center gap-4">
        <PersonAvatar person={profile.user} className="size-16 data-[size=lg]:size-16" />
        <div className="min-w-0">
          <h1 className="truncate font-display text-[2.25rem] leading-none font-semibold tracking-[-0.04em] lg:text-[2.75rem]">
            {profile.user.name}
          </h1>
          <p className="mt-1.5 truncate text-[15px] text-muted-foreground">
            {[meta, profile.netid].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>

      {!profile.onboarding_done ? (
        <Link
          href="/onboarding"
          className="mt-6 flex min-h-14 max-w-xl items-center gap-2 rounded-2xl bg-band px-5 py-3 font-semibold"
        >
          <span className="flex-1">Finish setting up: clubs and friends</span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
      ) : null}

      <div className="grid gap-x-14 lg:grid-cols-2">
        <div className="min-w-0">
      <SectionTitle>Name</SectionTitle>
      <div className="mt-4">
        <ProfileForm
          preferredName={profile.preferred_name}
          firstName={profile.first_name}
          lastName={profile.last_name}
          needsName={profile.needs_name}
        />
      </div>

      <LinkedinAndClubs
        linkedin={linkedin}
        memberships={memberships}
        linkedinHeading={
          <>
            <SectionTitle>LinkedIn</SectionTitle>
            <p className="mt-3 mb-3 text-sm text-muted-foreground">
              NEPO reads the clubs on your public profile. It never signs in to LinkedIn.
            </p>
          </>
        }
        clubsHeading={<SectionTitle>My clubs</SectionTitle>}
      />

        </div>
        <div className="min-w-0">
      <SectionTitle>Settings</SectionTitle>
      <SettingsToggles initial={profile.settings} />

      <SectionTitle>Appearance</SectionTitle>
      <p className="mt-3 mb-4 text-sm text-muted-foreground">
        Match device follows your phone or computer&apos;s light or dark setting. Your choice is saved in this browser.
      </p>
      <ThemeSwitch initial={theme} />

      {profile.is_admin ? (
        <>
          <SectionTitle>Admin</SectionTitle>
          <Link href="/admin" className="flex min-h-14 items-center gap-2 border-b font-semibold hover:text-brand">
            <span className="flex-1">
              {toCheck > 0 ? `${toCheck} ${toCheck === 1 ? "club" : "clubs"} to check` : "Club checks, jobs and roster names"}
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        </>
      ) : null}

      <SectionTitle>Account</SectionTitle>
      <div className="mt-4 space-y-3">
        <form action="/api/auth/logout" method="post">
          <Button type="submit" size="tap" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
        <DeleteAccount />
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            What NEPO knows about you
          </Link>
        </p>
      </div>
        </div>
      </div>
    </Page>
  );
}
