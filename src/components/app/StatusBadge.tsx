import { cn } from "@/lib/utils";

const STYLES: Record<string, { label: string; className: string }> = {
  verified: { label: "Verified", className: "bg-success-soft text-success" },
  likely: { label: "Likely", className: "bg-warning-soft text-warning" },
  claimed: { label: "Self-reported", className: "bg-muted text-muted-foreground" },
  // Shown only to the owner.
  disputed: { label: "Couldn't confirm", className: "bg-destructive/10 text-destructive" },
};

/**
 * Membership status badge (section 13): green "Verified" with a link to the
 * evidence, amber "Likely", grey "Self-reported", and for the owner only
 * "Couldn't confirm".
 */
export function StatusBadge({ status, evidenceUrl, className }: { status: string; evidenceUrl?: string | null; className?: string }) {
  const style = STYLES[status];
  if (!style) return null;
  const body = (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2 font-mono text-[11px] whitespace-nowrap",
        style.className,
        className,
      )}
    >
      {style.label}
      {evidenceUrl ? <span aria-hidden>↗</span> : null}
    </span>
  );
  if (!evidenceUrl) return body;
  return (
    <a
      href={evidenceUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${style.label}: open the source`}
      className="inline-flex min-h-11 items-center rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {body}
    </a>
  );
}
