import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Standard page frame inside the authenticated shell: an optional mono kicker, a large title,
 * and a padded column. Phone first; on wide screens the shell adds the sidebar and more room.
 */
export function Page({
  title,
  subtitle,
  kicker,
  back,
  backLabel = "Back",
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: React.ReactNode;
  /** A small mono line above the title, e.g. "Yale Student Investment Group". */
  kicker?: React.ReactNode;
  /** Href for a back link, for detail pages. */
  back?: string;
  backLabel?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("px-5 pt-6 pb-10 lg:px-14 lg:pt-12", className)}>
      {back ? (
        <Link
          href={back}
          className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel}
        </Link>
      ) : null}
      {title ? (
        <header className="mb-6 flex items-end gap-4 lg:mb-8">
          <div className="min-w-0 flex-1">
            {kicker ? <p className="mb-2.5 font-mono text-xs text-muted-foreground">{kicker}</p> : null}
            <h1 className="font-display text-[2.5rem] leading-[0.98] font-semibold tracking-[-0.04em] text-balance lg:text-[3.25rem]">
              {title}
            </h1>
            {subtitle ? <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </div>
  );
}

/** A section heading sitting on an ink rule; lists under it use hairline rows. */
export function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={cn("mt-10 border-b border-foreground pb-2.5 text-[15px] font-semibold text-foreground", className)}>{children}</h2>
  );
}

/** Small mono label, as used above titles and for quiet metadata. */
export function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("font-mono text-xs text-muted-foreground", className)}>{children}</p>;
}
