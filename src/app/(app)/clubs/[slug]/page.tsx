import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/app/EmptyState";
import { Page, SectionTitle } from "@/components/app/Page";
import { PersonRow, personMeta } from "@/components/app/PersonAvatar";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ClubActions } from "@/components/clubs/ClubActions";
import { AppError } from "@/lib/errors";
import { pageUser } from "@/server/auth/page";
import { getClubBySlug, listClubMembers, type ClubMember } from "@/server/clubs/service";
import { findPaths } from "@/server/paths/findPaths";

function MemberList({ members }: { members: ClubMember[] }) {
  return (
    <ul className="divide-y border-b">
      {members.map((m) => (
        <li key={m.person.netid}>
          <PersonRow
            person={m.person}
            detail={[m.title ?? (m.role === "alum" ? "Alum" : null), personMeta(m.person)].filter(Boolean).join(" · ") || "Member"}
            action={<StatusBadge status={m.status} evidenceUrl={m.evidence_url} />}
          />
        </li>
      ))}
    </ul>
  );
}

export default async function ClubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, me } = await pageUser(`/clubs/${slug}`);
  let club;
  try {
    club = await getClubBySlug(db, slug);
  } catch (err) {
    if (err instanceof AppError) notFound();
    throw err;
  }
  const [members, paths] = await Promise.all([
    listClubMembers(db, me.viewer, club.id),
    findPaths(db, me.person.netid, club.id, 50),
  ]);
  const board = members.filter((m) => m.role === "board");
  const rest = members.filter((m) => m.role !== "board");
  const isMember = paths.emptyReason === "already_member";
  const oneHop = paths.results.filter((r) => r.hops === 1).length;
  const twoHop = paths.results.filter((r) => r.hops === 2).length;
  const label = club.shortName?.trim() || club.name;
  const employer = club.kind === "employer";

  return (
    <Page
      title={club.name}
      back={employer ? "/clubs?kind=employer" : "/clubs"}
      backLabel={employer ? "Companies" : "Clubs"}
      kicker={employer ? "Where Yale students spent a summer" : [club.shortName !== club.name ? club.shortName : null, club.category].filter(Boolean).join(" · ")}
    >
      <div className="max-w-3xl">
      {club.status === "unreviewed" ? (
        <p className="mb-4 max-w-2xl rounded-2xl bg-band px-4 py-3 text-sm text-muted-foreground">
          A student added this club and NEPO hasn&apos;t checked it yet. Until it has, only the people in it see it in
          the Clubs list.
        </p>
      ) : null}
      {club.description ? <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">{club.description}</p> : null}
      {club.website ? (
        <a href={club.website} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] underline underline-offset-4 hover:text-brand">
          {club.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : null}

      <div className="mt-6 rounded-2xl bg-band p-5 lg:p-6">
      {!isMember ? (
        <p className="mb-4 font-display text-xl leading-snug font-semibold tracking-[-0.02em] lg:text-2xl">
          {employer
            ? oneHop + twoHop === 0
              ? "None of your friends worked here or know someone who did, as far as NEPO can tell."
              : `${oneHop} ${oneHop === 1 ? "friend" : "friends"} worked at ${label}${twoHop > 0 ? `, and ${twoHop} more ${twoHop === 1 ? "knows" : "know"} someone who did` : ""}.`
            : oneHop + twoHop === 0
              ? "None of your friends connect you to this club yet."
              : `${oneHop} ${oneHop === 1 ? "friend is" : "friends are"} in ${label}${twoHop > 0 ? `, and ${twoHop} more ${twoHop === 1 ? "knows" : "know"} someone who is` : ""}.`}
        </p>
      ) : null}

        <ClubActions clubId={club.id} clubLabel={label} isMember={isMember} employer={employer} />
      </div>

      {members.length === 0 ? (
        employer ? (
          <EmptyState title="Nobody listed" className="mt-6">
            No one on the career office&apos;s summer peer list is shown for {label} right now.
          </EmptyState>
        ) : (
          <EmptyState title="No members known yet" className="mt-6">
            NEPO hasn&apos;t found a public roster for {label}. If you&apos;re a member, tap &ldquo;I&apos;m in this club&rdquo; so friends can find you.
          </EmptyState>
        )
      ) : (
        <>
          {board.length > 0 ? (
            <>
              <SectionTitle>Board</SectionTitle>
              <MemberList members={board} />
            </>
          ) : null}
          {rest.length > 0 ? (
            <>
              <SectionTitle>{employer ? "Yale students who were here" : "Members"}</SectionTitle>
              <MemberList members={rest} />
            </>
          ) : null}
        </>
      )}
      </div>
    </Page>
  );
}
