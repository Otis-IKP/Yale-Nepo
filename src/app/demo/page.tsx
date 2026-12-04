import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PathSketch } from "@/components/app/PathSketch";
import { Wordmark } from "@/components/app/TabBar";
import { publicDemoEnabled } from "@/server/auth/demo";
import { StartDemo } from "./StartDemo";

export const metadata: Metadata = { title: "Demo" };

/**
 * The way into the public demo, linked from the website. It reads no data: the made-up student for a
 * visit is only created when the visitor presses the button (POST /api/auth/demo/start).
 */
export default async function DemoPage() {
  await connection();
  if (!publicDemoEnabled()) notFound();

  return (
    <div className="flex min-h-dvh flex-col px-5 lg:px-12">
      <header className="flex h-[76px] items-center">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col items-center justify-center gap-10 py-8 lg:flex-row lg:gap-20">
        <PathSketch className="hidden w-full lg:order-2 lg:block lg:max-w-[520px]" />
        <div className="w-full max-w-[500px] lg:order-1">
          <p className="font-mono text-xs text-muted-foreground">Demo</p>
          <h1 className="mt-4 font-display text-[2.5rem] leading-[0.98] font-semibold tracking-[-0.04em] text-balance lg:text-[3.5rem]">
            NEPO, if all of Yale were on it.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            You&apos;ll be Maya, a sophomore in Berkeley with a few dozen friends. Search any club or company, see who
            can get you in, and have the ask drafted for you.
          </p>
          <ul className="mt-6 space-y-2 border-t pt-5 text-sm leading-relaxed text-muted-foreground">
            <li>Every student in the demo is made up. No real Yale student appears in it.</li>
            <li>The clubs and companies are real; who is in them is invented.</li>
            <li>What you do here is yours alone and is deleted after a day.</li>
          </ul>
          <div className="mt-8">
            <StartDemo />
          </div>
        </div>
      </main>
      <footer className="flex h-16 items-center justify-between gap-4 border-t text-sm text-muted-foreground">
        <span>
          <span className="font-display font-bold text-foreground">nepo</span> · for Yale students
        </span>
        <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
          Sign in with a Yale email
        </Link>
      </footer>
    </div>
  );
}
