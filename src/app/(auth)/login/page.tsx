import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-between px-6 pt-20 pb-10">
      <div>
        <div className="text-sm font-semibold tracking-widest text-primary">YALE NEPO</div>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance">
          Get into clubs and companies through people you already know.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Tell NEPO which club or company you&apos;re aiming for. It finds the friend best placed to help, drafts the
          ask, and keeps track of the intro.
        </p>
        {params.ref ? (
          <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm">
            A friend added you on NEPO. Sign in to see their request.
          </p>
        ) : null}
      </div>

      <div className="mt-10 space-y-4">
        <EmailLoginForm next={next} startAt={awaitingNetid ? "netid" : "email"} />
        {demoAccounts.length > 0 ? <DemoLoginForm next={next} accounts={demoAccounts} /> : null}
        {devLogin ? <DevLoginForm next={next} /> : null}
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/privacy" className="underline underline-offset-4">
            What NEPO knows and how to remove yourself
          </Link>
        </p>
      </div>
    </main>
  );
}
