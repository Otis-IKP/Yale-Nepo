"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

/** "Find my way in" runs a path search; "I'm in this club" self-reports a membership. */
export function ClubActions({
  clubId,
  clubLabel,
  isMember,
  employer = false,
}: {
  clubId: string;
  clubLabel: string;
  isMember: boolean;
  /** A place students spent a summer: the search works the same, but nobody adds themselves here. */
  employer?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"find" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  async function find() {
    setPending("find");
    setError(null);
    try {
      const res = await api<{ search_id: string }>("/api/paths", { body: { club_id: clubId } });
      router.push(`/paths/${res.search_id}`);
    } catch (err) {
      setError(errorMessage(err));
      setPending(null);
    }
  }

  async function join() {
    setPending("join");
    setError(null);
    try {
      await api("/api/memberships", { body: { club_id: clubId } });
      setJoined(true);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  if (isMember || joined) {
    return (
      <p className="text-[15px]">
        {employer
          ? `You're listed as having spent a summer at ${clubLabel}. Friends interested in it may be pointed to you.`
          : `You're in ${clubLabel}. Friends looking for a way in may be pointed to you. Manage your clubs under Me.`}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Button size="tap" className="w-full sm:w-auto sm:px-7" onClick={find} disabled={pending !== null}>
        {pending === "find" ? "Looking…" : employer ? "Find who I know here" : "Find my way in"}
      </Button>
      {employer ? null : (
        <Button size="tap" variant="outline" className="w-full sm:w-auto sm:px-7" onClick={join} disabled={pending !== null}>
          {pending === "join" ? "Adding…" : "I'm in this club"}
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
