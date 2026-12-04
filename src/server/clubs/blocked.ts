import { normalizeClubName } from "./aliases";

/**
 * Organisations NEPO never lists: Yale's senior ("secret") societies. They are not in the club list, and
 * nobody can add one, whether by typing its name, through a LinkedIn import or through research.
 */
const BLOCKED = new Set(
  [
    "Skull and Bones",
    "Scroll and Key",
    "Wolf's Head",
    "Wolfs Head",
    "Book and Snake",
    "Berzelius",
    "Elihu",
    "Elihu Club",
    "Manuscript",
    "St. Elmo",
    "Saint Elmo",
    "Mace and Chain",
    "Aurelian",
    "Aurelian Honor Society",
    "Sage and Chalice",
    "Myth and Sword",
    "Spade and Grave",
    "Ring and Candle",
  ].map(normalizeClubName),
);

export function isBlockedClubName(name: string): boolean {
  const norm = normalizeClubName(name);
  if (/\b(secret|senior) societ(y|ies)\b/.test(norm)) return true;
  const bare = norm.replace(/ (at|of) yale$/, "").replace(/ (society|club)$/, "").trim();
  return BLOCKED.has(norm) || BLOCKED.has(bare);
}
