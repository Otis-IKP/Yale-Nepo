import type { Role, Tie, VisibleStatus } from "./score";

/**
 * `why` sentences (section 11.4). Built from templates, not an LLM, so they
 * are instant and never wrong about the facts.
 */

export type ExplainInput = {
  tie: Tie;
  connectorFirstName: string;
  clubShort: string;
  /** `employer` switches to "interned at X in summer 2025" wording. */
  orgKind?: "club" | "employer";
} & (
  | {
      kind: "member";
      role: Role;
      title: string | null;
      status: VisibleStatus;
      evidenceSource: string | null;
    }
  | { kind: "via_friend"; targetName: string; targetRole: Role; targetTitle: string | null }
  | { kind: "via_shared_club"; targetName: string; targetRole: Role; targetTitle?: string | null; sharedClub: string }
);

const VOWEL = /^[aeiou]/i;

function article(word: string): string {
  return VOWEL.test(word) ? "an" : "a";
}

/** "a YSIG analyst", or for a name that starts with "the": "a member of the Dramat", "a producer at the Dramat". */
function memberOf(clubShort: string, word: string): string {
  if (/^the /i.test(clubShort)) return `${article(word)} ${word} ${word.endsWith("member") ? "of" : "at"} ${clubShort}`;
  return `${article(clubShort)} ${clubShort} ${word}`;
}

function roleWord(role: Role, title: string | null): string {
  if (title?.trim()) return title.trim().toLowerCase();
  if (role === "board") return "board member";
  if (role === "alum") return "alum";
  return "member";
}

export function evidenceSuffix(status: VisibleStatus, evidenceSource: string | null): string {
  if (status === "verified") {
    if (!evidenceSource) return " (confirmed)";
    if (evidenceSource === "club_site") return " (confirmed on the club's site)";
    const names: Record<string, string> = {
      yale_connect: "Yale Connect",
      campus_news: "campus news",
      linkedin: "LinkedIn",
      other: "a public source",
    };
    return ` (confirmed by ${names[evidenceSource] ?? "a public source"})`;
  }
  if (status === "likely") return " (likely, from public sources)";
  return " (self-reported)";
}

/**
 * "interned at Acme in summer 2025", from the title the summer import writes
 * ("Summer intern, 2025"). Exported so screens can say the same thing.
 */
export function workedAt(employer: string, title: string | null): string {
  const t = title?.toLowerCase() ?? "";
  const verb = t.includes("intern")
    ? "interned"
    : t.includes("research")
      ? "did research"
      : t.includes("volunteer")
        ? "volunteered"
        : t.includes("study")
          ? "studied"
          : "worked";
  const year = title?.match(/\b(20\d{2})\b/)?.[1];
  return `${verb} at ${employer}${year ? ` in summer ${year}` : ""}`;
}

function explainEmployer(input: ExplainInput): string {
  const F = input.connectorFirstName;
  const added = input.tie === "one_sided";
  if (input.kind === "member") {
    const did = workedAt(input.clubShort, input.title);
    return added ? `You added ${F}, who ${did}.` : `${F} is your friend and ${did}.`;
  }
  const did = workedAt(input.clubShort, input.targetTitle ?? null);
  const lead = added ? `You added ${F}, who is` : `${F} is your friend and is`;
  if (input.kind === "via_friend") return `${lead} friends with ${input.targetName}, who ${did}.`;
  return `${lead} in ${input.sharedClub} with ${input.targetName}, who ${did}.`;
}

export function explainPath(input: ExplainInput): string {
  if (input.orgKind === "employer") return explainEmployer(input);
  const F = input.connectorFirstName;
  const lead = input.tie === "one_sided" ? `You added ${F}, who is` : `${F} is your friend and`;
  const is = input.tie === "one_sided" ? "" : " is";

  if (input.kind === "member") {
    const word = roleWord(input.role, input.title);
    return `${lead} ${memberOf(input.clubShort, word)}${evidenceSuffix(input.status, input.evidenceSource)}.`;
  }
  if (input.kind === "via_friend") {
    const word = roleWord(input.targetRole, input.targetTitle);
    const possessive =
      input.targetRole === "board" && input.targetTitle
        ? `${input.clubShort}'s ${word}`
        : memberOf(input.clubShort, word);
    return `${lead}${is} friends with ${input.targetName}, ${possessive}.`;
  }
  const tail =
    input.targetRole === "board" ? `who is on ${input.clubShort}'s board` : `who is in ${input.clubShort}`;
  return `${lead}${is} in ${input.sharedClub} with ${input.targetName}, ${tail}.`;
}
