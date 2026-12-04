"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle, Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export type ClubOption = {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  category: string | null;
  kind?: "club" | "employer";
  member_count?: number;
};

/**
 * Club search box with a results list underneath. Used on Home ("Which club
 * do you want in on?"), in onboarding and on /me ("Add clubs yourself").
 * With `allowUnknown`, a name that matches nothing can be submitted as typed.
 */
export function ClubTypeahead({
  onSelect,
  onCreate,
  allowUnknown = false,
  placeholder = "Search clubs",
  autoFocus = false,
  large = false,
  disabled = false,
  label = "Search clubs",
  includeEmployers = false,
}: {
  onSelect: (club: ClubOption) => void;
  /** Called with the typed name when `allowUnknown` and the user picks "Add …". */
  onCreate?: (name: string) => void;
  allowUnknown?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  large?: boolean;
  disabled?: boolean;
  label?: string;
  /** Also search the places students spent a summer (Home only). */
  includeEmployers?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ClubOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const listId = useId();
  const latest = useRef(0);

  // Typing updates the query and the loading/reset state together; the
  // effect below only runs the debounced request.
  function onQueryChange(value: string) {
    setQ(value);
    if (value.trim().length < 2) {
      latest.current++;
      setResults([]);
      setSearched(false);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const run = ++latest.current;
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ clubs: ClubOption[] }>(`/api/clubs?q=${encodeURIComponent(term)}${includeEmployers ? "&kind=any" : ""}`);
        if (run !== latest.current) return;
        setResults(res.clubs.slice(0, 8));
        setSearched(true);
      } catch {
        if (run === latest.current) setResults([]);
      } finally {
        if (run === latest.current) setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [q, includeEmployers]);

  function reset() {
    onQueryChange("");
  }

  const term = q.trim();
  const exact = results.some(
    (c) => c.name.toLowerCase() === term.toLowerCase() || c.short_name?.toLowerCase() === term.toLowerCase(),
  );
  const showCreate = allowUnknown && onCreate && searched && term.length >= 2 && !exact;

  function pick(club: ClubOption) {
    reset();
    onSelect(club);
  }

  return (
    <div>
      <div className="relative">
        <Search
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
            large ? "left-0 size-5" : "left-3.5 size-4",
          )}
          aria-hidden
        />
        <Input
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={results.length > 0 || Boolean(showCreate)}
          aria-controls={listId}
          aria-autocomplete="list"
          value={q}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          className={cn("pr-9", large ? "h-16 rounded-none border-0 border-b-2 border-foreground bg-transparent pl-8 font-display text-[26px] tracking-[-0.02em] focus-visible:border-brand focus-visible:ring-0 lg:text-[30px]" : "h-12 pl-10")}
        />
        {loading ? (
          <LoaderCircle
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-label="Searching"
          />
        ) : null}
      </div>

      <ul id={listId} role="listbox" aria-label="Clubs" className={cn("mt-3 divide-y overflow-hidden rounded-2xl border bg-background", results.length === 0 && !showCreate && "hidden")}>
        {results.map((club) => (
          <li key={club.id} role="option" aria-selected={false}>
            <button
              type="button"
              onClick={() => pick(club)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{club.name}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {club.kind === "employer"
                    ? `Summer work · ${club.member_count ?? 0} Yale ${club.member_count === 1 ? "student" : "students"}`
                    : [club.short_name !== club.name ? club.short_name : null, club.category].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          </li>
        ))}
        {showCreate ? (
          <li role="option" aria-selected={false}>
            <button
              type="button"
              onClick={() => {
                onCreate?.(term);
                reset();
              }}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            >
              <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                Add “{term}” <span className="text-muted-foreground">as a new club</span>
              </span>
            </button>
          </li>
        ) : null}
      </ul>

      {searched && results.length === 0 && !showCreate && !loading ? (
        <p className="mt-2 px-1 text-sm text-muted-foreground">
          {includeEmployers ? `Nothing matches “${term}”. Try a club's full name or initials, or a company name.` : `No club matches “${term}”. Try its full name or initials.`}
        </p>
      ) : null}
    </div>
  );
}
