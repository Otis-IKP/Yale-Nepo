import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "What NEPO knows" };

/** Public page linked from /login (privacy rule 5). It shows no directory data. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-5 pt-12 pb-16 lg:pt-16">
      <Link href="/login" className="text-sm text-muted-foreground underline underline-offset-4">
        Back to sign in
      </Link>
      <h1 className="mt-6 font-display text-[2.5rem] leading-[0.98] font-semibold tracking-[-0.04em] text-balance lg:text-[3.25rem]">
        What NEPO knows and how to remove yourself
      </h1>

      <div className="mt-8 space-y-8 text-base leading-relaxed">
        <section>
          <h2 className="border-b border-foreground pb-2.5 text-[15px] font-semibold">Who can use NEPO</h2>
          <p className="mt-3 text-muted-foreground">
            Only people who sign in with a Yale email address and a matching NetID. Nothing about any student is shown to anyone who has not signed
            in.
          </p>
        </section>

        <section>
          <h2 className="border-b border-foreground pb-2.5 text-[15px] font-semibold">What NEPO keeps about you if you have never signed in</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Your name, residential college, class year and directory photo, from the Yale student directory.</li>
            <li>
              Student organisations you publicly belong to, with your role, when a public page says so: a club&apos;s
              own roster, Yale Connect, or campus news.
            </li>
            <li>For each of those, the link to the public page and a short quote from it.</li>
            <li>
              Where you worked over the summer, if you added yourself to the Yale career office&apos;s summer peer
              list: the employer, its industry, the kind of role and the city. Nothing else from that list is kept.
              Signed-in Yale students can see that you were there, and NEPO may suggest a friend of yours ask you
              about it, the same way it does for clubs.
            </li>
          </ul>
          <p className="mt-2 text-muted-foreground">
            NEPO does not show your email, phone number or major to anyone, and it never logs in to LinkedIn. Club
            memberships come only from public pages, and one without a public source is not kept. Hiding yourself
            below removes your summer work as well.
          </p>
        </section>

        <section>
          <h2 className="border-b border-foreground pb-2.5 text-[15px] font-semibold">What NEPO keeps if you sign in</h2>
          <p className="mt-3 text-muted-foreground">
            The friends you add, the clubs you tell it about, and the intros you send or
            receive. Your friend list is visible only to you. If you upload a LinkedIn PDF, it is read once and
            discarded; only the list of organisations and roles is kept.
          </p>
          <p className="mt-2 text-muted-foreground">
            You sign in with a code sent to your Yale email. NEPO does not keep the address: it stores a scrambled
            fingerprint of it, which lets it recognise you next time and cannot be used to email you. The only email
            NEPO ever sends is that sign-in code, to you.
          </p>
        </section>

        <section>
          <h2 className="border-b border-foreground pb-2.5 text-[15px] font-semibold">NEPO never contacts anyone for you</h2>
          <p className="mt-3 text-muted-foreground">
            It drafts messages; you decide whether to send them. Nobody is emailed or texted automatically, and saying
            no to an intro takes one tap and needs no reason.
          </p>
        </section>

        <section className="rounded-2xl bg-band p-5">
          <h2 className="border-b border-foreground pb-2.5 text-[15px] font-semibold">How to remove yourself</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Sign in with your Yale email. You do not need to finish setting up an account.</li>
            <li>
              Open <span className="font-medium text-foreground">Me</span> and turn on{" "}
              <span className="font-medium text-foreground">Hide me from NEPO</span>.
            </li>
          </ol>
          <p className="mt-2 text-muted-foreground">
            You then disappear from search, club and company pages and intro suggestions, and NEPO stops looking you up. To erase
            your account as well, choose <span className="font-medium text-foreground">Delete account</span> on the
            same page; you stay hidden afterwards.
          </p>
          <Link href="/login?next=/me" className="mt-3 inline-block font-medium text-primary underline underline-offset-4">
            Sign in to hide yourself
          </Link>
        </section>
      </div>
    </main>
  );
}
