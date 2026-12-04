import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PathSketch } from "@/components/app/PathSketch";
import { Wordmark } from "@/components/app/TabBar";
import { safeNext } from "@/server/auth/next";
import { getCurrentUser } from "@/server/auth/guards";
import { pendingEmail } from "@/server/auth/emailLogin";
import { getSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { env } from "@/server/env";
import { listDemoAccounts, demoLoginCode } from "@/server/auth/demo";
import { DemoLoginForm } from "./DemoLoginForm";
import { DevLoginForm } from "./DevLoginForm";
import { EmailLoginForm } from "./EmailLoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; ref?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser(getDb())) redirect(next);
  const devLogin = env().DEV_LOGIN_ENABLED;
  // Someone whose code was just accepted but who has not confirmed a NetID yet picks up at that step.
  const awaitingNetid = pendingEmail(await getSession()) !== null;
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
            Get into clubs and companies through people you already know.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Tell NEPO which club or company you&apos;re aiming for. It finds the friend best placed to help, drafts the
            ask, and keeps track of the intro.
          </p>
          {params.ref ? (
            <p className="mt-5 rounded-2xl bg-band px-4 py-3 text-sm">A friend added you on NEPO. Sign in to see their request.</p>
          ) : null}

          <div className="mt-8 space-y-4">
            <EmailLoginForm next={next} startAt={awaitingNetid ? "netid" : "email"} />
            <p className="border-t pt-4 text-sm leading-relaxed text-muted-foreground">
              Your name, college and class year come from the Yale directory, so there&apos;s nothing else to fill in.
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
