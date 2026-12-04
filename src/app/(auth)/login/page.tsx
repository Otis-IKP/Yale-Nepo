import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { PathSketch } from "@/components/app/PathSketch";
import { Wordmark } from "@/components/app/TabBar";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { safeNext } from "@/server/auth/cas";
import { getCurrentUser } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { env } from "@/server/env";
import { listDemoAccounts, demoLoginCode } from "@/server/auth/demo";
import { DemoLoginForm } from "./DemoLoginForm";
import { DevLoginForm } from "./DevLoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; ref?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser(getDb())) redirect(next);
  const devLogin = env().DEV_LOGIN_ENABLED;
  // Demo sign-in appears only while DEMO_LOGIN_CODE is set and the demo students have been seeded.
  const demoAccounts = demoLoginCode() ? await listDemoAccounts(getDb()) : [];

  return (
    <div className="flex min-h-dvh flex-col px-5 lg:px-12">
      <header className="flex h-[76px] items-center">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col items-center justify-center gap-10 py-8 lg:flex-row lg:gap-20">
        <PathSketch className="w-full max-w-[360px] lg:order-2 lg:max-w-[520px]" />
        <div className="w-full max-w-[500px] lg:order-1">
          <p className="font-mono text-xs text-muted-foreground">Sign in</p>
          <h1 className="mt-4 font-display text-[2.5rem] leading-[0.98] font-semibold tracking-[-0.04em] text-balance lg:text-[3.5rem]">
            Sign in with your Yale NetID.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            NEPO is for Yale students. You sign in on Yale&apos;s own page, so NEPO never sees your password.
          </p>
          {params.ref ? (
            <p className="mt-5 rounded-2xl bg-band px-4 py-3 text-sm">A friend added you on NEPO. Sign in to see their request.</p>
          ) : null}

          <div className="mt-8 space-y-4">
            {params.error ? (
              <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                Yale sign-in didn&apos;t go through. Please try again.
              </p>
            ) : null}
            {/* A plain link: CAS needs a full-page navigation, not a client-side one. */}
            <a
              href={`/api/auth/cas/login?next=${encodeURIComponent(next)}`}
              className={cn(buttonVariants({ size: "tap" }), "h-14 w-full px-7 text-base sm:w-auto")}
            >
              Sign in with Yale
              <ArrowRight aria-hidden />
            </a>
            <p className="border-t pt-4 text-sm leading-relaxed text-muted-foreground">
              Your name, college and class year come from the Yale directory, so there&apos;s nothing to fill in.
            </p>
            {demoAccounts.length > 0 ? <DemoLoginForm next={next} accounts={demoAccounts} /> : null}
            {devLogin ? <DevLoginForm next={next} /> : null}
          </div>
        </div>
      </main>
      <footer className="flex h-16 items-center justify-between gap-4 border-t text-sm text-muted-foreground">
        <span>
          <span className="font-display font-bold text-foreground">nepo</span> · for Yale students
        </span>
        <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
          What NEPO knows and how to remove yourself
        </Link>
      </footer>
    </div>
  );
}
