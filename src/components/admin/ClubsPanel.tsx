"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClubTypeahead } from "@/components/clubs/ClubTypeahead";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

export type ReviewClub = {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  website: string | null;
  description: string | null;
  category: string | null;
  created_at: string;
  roster_crawled_at: string | null;
  member_count: number;
  added_by: { netid: string; name: string; how: string }[];
  similar: { id: string; name: string; slug: string }[];
};

type Act = (key: string, fn: () => Promise<string | void>) => Promise<void>;

/**
 * One club waiting to be checked: who added it, where to look it up, clubs it might duplicate, and the
 * three outcomes. Approve lists it for everyone (with any corrections made here); Merge folds it into a
 * club NEPO already has; Reject hides it and drops the memberships claimed in it.
 */
function ReviewCard({
  club,
  categories,
  busy,
  act,
  crawl,
}: {
  club: ReviewClub;
  categories: readonly string[];
  busy: string | null;
  act: Act;
  crawl: (id: string, name: string) => Promise<void>;
}) {
  const [name, setName] = useState(club.name);
  const [shortName, setShortName] = useState(club.short_name ?? "");
  const [category, setCategory] = useState(club.category ?? "other");
  const [website, setWebsite] = useState(club.website ?? "");
  const [description, setDescription] = useState(club.description ?? "");
  const [merging, setMerging] = useState(false);
  const q = encodeURIComponent(`"${club.name}" Yale`);
  const added = new Date(club.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const field = "h-11 w-full rounded-xl border border-input bg-background px-3 text-base";

  const merge = (intoId: string, intoName: string) =>
    act(`merge:${club.id}`, async () => {
      await api(`/api/admin/clubs/${club.id}/merge`, { body: { into_id: intoId } });
      return `Merged “${club.name}” into ${intoName}.`;
    });

  return (
    <li className="space-y-3 rounded-2xl border px-4 py-4">
      <div>
        <div className="font-semibold">{club.name}</div>
        <p className="mt-1 text-sm text-muted-foreground">
          Added {added}.{" "}
          {club.member_count === 0
            ? "Nobody is in it."
            : `${club.added_by.map((m) => `${m.name} (${m.netid}) ${m.how}`).join("; ")}${
                club.member_count > club.added_by.length ? `, and ${club.member_count - club.added_by.length} more` : ""
              }.`}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {club.website
            ? "The roster search found a site (below)."
            : club.roster_crawled_at
              ? "The roster search found no site for it."
              : "The roster search has not run for it yet."}
        </p>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a className="underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/search?q=${q}`}>
          Search the web
        </a>
        <a
          className="underline underline-offset-4"
          target="_blank"
          rel="noopener noreferrer"
          href={`https://yaleconnect.yale.edu/club_signup?view=all&search=${encodeURIComponent(club.name)}`}
        >
          Look on Yale Connect
        </a>
        {club.website ? (
          <a className="underline underline-offset-4 break-all" target="_blank" rel="noopener noreferrer" href={club.website}>
            Open its site
          </a>
        ) : null}
      </div>

      {club.similar.length > 0 ? (
        <div className="rounded-xl bg-band px-3 py-2 text-sm">
          <p className="text-muted-foreground">Could be the same as a club NEPO already has:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {club.similar.map((s) => (
              <Button key={s.id} size="sm" variant="outline" disabled={busy !== null} onClick={() => merge(s.id, s.name)}>
                Merge into {s.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          Name
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Short name or initials
          <input className={field} value={shortName} onChange={(e) => setShortName(e.target.value)} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Category
          <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Website
          <input className={field} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" inputMode="url" />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
          One-line description
          <input className={field} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="tap"
          disabled={busy !== null || name.trim().length < 2}
          onClick={() =>
            act(`approve:${club.id}`, async () => {
              await api(`/api/admin/clubs/${club.id}`, {
                method: "PATCH",
                body: {
                  name: name.trim(),
                  short_name: shortName.trim() || null,
                  category,
                  website: website.trim() || null,
                  description: description.trim() || null,
                  status: "active",
                },
              });
              return `Approved ${name.trim()}. It is now listed for everyone.`;
            })
          }
        >
          {busy === `approve:${club.id}` ? "Approving…" : "It exists: approve"}
        </Button>
        <Button
          size="tap"
          variant="outline"
          disabled={busy !== null}
          onClick={() =>
            act(`reject:${club.id}`, async () => {
              await api(`/api/admin/clubs/${club.id}/reject`, { method: "POST" });
              return `Rejected “${club.name}”. It is hidden and nobody is listed in it.`;
            })
          }
        >
          {busy === `reject:${club.id}` ? "Rejecting…" : "Not a real club: reject"}
        </Button>
        <Button size="tap" variant="ghost" disabled={busy !== null} onClick={() => setMerging((v) => !v)}>
          Merge into another club
        </Button>
        <Button size="tap" variant="ghost" disabled={busy !== null} onClick={() => crawl(club.id, club.name)}>
          {busy === `crawl:${club.id}` ? "Queueing…" : "Search for its roster"}
        </Button>
      </div>
      {merging ? (
        <ClubTypeahead
          label={`Merge “${club.name}” into`}
          placeholder="Find the club it duplicates"
          disabled={busy !== null}
          onSelect={(target) => merge(target.id, target.name)}
        />
      ) : null}
    </li>
  );
}

/** Crawl one club or all, and review clubs that agents or users created. */
export function ClubsPanel({ unreviewed, categories }: { unreviewed: ReviewClub[]; categories: readonly string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function act(key: string, fn: () => Promise<string | void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const message = await fn();
      if (message) setNotice(message);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const crawl = (id: string, name: string) =>
    act(`crawl:${id}`, async () => {
      const res = await api<{ enqueued: boolean }>(`/api/admin/clubs/${id}/crawl`, { method: "POST" });
      return res.enqueued ? `Queued a roster crawl for ${name}.` : `A crawl for ${name} is already queued or running.`;
    });

  return (
    <div className="space-y-3">
      <div>
        <ClubTypeahead
          label="Crawl one club's roster"
          placeholder="Crawl one club's roster"
          disabled={busy !== null}
          onSelect={(club) => crawl(club.id, club.name)}
        />
      </div>
      <Button
        size="tap"
        variant="outline"
        className="w-full"
        disabled={busy !== null}
        onClick={() =>
          act("crawl-all", async () => {
            const res = await api<{ clubs: number; enqueued: number }>("/api/admin/clubs/crawl-all", { method: "POST" });
            return `Queued ${res.enqueued} of ${res.clubs} clubs. The rest were crawled recently.`;
          })
        }
      >
        {busy === "crawl-all" ? "Queueing…" : "Crawl all clubs"}
      </Button>
      {notice ? (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <h3 className="pt-2 text-sm font-medium text-muted-foreground">
        Clubs to check{unreviewed.length > 0 ? ` (${unreviewed.length})` : ""}
      </h3>
      {unreviewed.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
          Nothing to check. A club that a student types in, or that a LinkedIn import or research names for the first
          time, lands here. Until you approve it, only the people in it can see it.
        </p>
      ) : (
        <ul className="space-y-3">
          {unreviewed.map((c) => (
            <ReviewCard key={c.id} club={c} categories={categories} busy={busy} act={act} crawl={crawl} />
          ))}
        </ul>
      )}
    </div>
  );
}
