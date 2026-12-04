# NEPO: what this repository is and what it is for

This file is the source of truth for what NEPO does and what it is meant to do. Coding agents should read
it before changing anything. If code, tests or another document disagree with this file, stop and ask
which is right before building on either; when behaviour is changed on purpose, update this file in the
same change.

## Goal

NEPO helps a Yale student reach a club or a company through people they already know. The student says
which club they want to join, or which company they want to hear about. NEPO finds which of their friends
is best placed to help (a friend who is in the club or interned at the company, or a friend who knows
someone who did), explains why, and drafts a short message asking for the chat or the intro. The student
sends that message themselves.

## Rules that do not bend

- **NEPO drafts; the student sends.** The app writes the message and hands it over, either copied into the
  student's own Messages app or placed in the friend's NEPO inbox. NEPO never sends a text, email or push
  notification to anyone about an intro, and it cannot be texted. The one email it sends is a sign-in code
  to the person signing in. Do not add SMS, iMessage, a chat bot, a phone number field or any
  other outbound or inbound messaging.
- **Yale only.** Sign-in is by a code emailed to an @yale.edu address, then a NetID that the Yale directory
  ties to that address. Everything past sign-in needs that session. The one way in without a Yale email is
  the public demo (section 2.1), whose visitors see only made-up students.
- **Privacy rules are requirements**, not preferences. They are listed in [section 3](#3-privacy-rules)
  and enforced by tests. A change that weakens one needs the owner's say-so.
- **Only Claude.** Every model call goes to Claude through the Anthropic API. Do not add another provider.
- **Facts come from code, not the model.** Who knows whom, who is in which club and why a path was chosen
  are computed and templated. Claude is used for research with cited sources and for drafting the message.

## What is in the repository

| Part | Folder | What it is |
|---|---|---|
| **The app** | repo root (`src/`) | Next.js web app and API: sign-in, friends, clubs, path finding, message drafting and the intro inbox. Holds all the data. |
| **The website** | `website/` | Static Astro site at [yalenepo.xyz](https://yalenepo.xyz). Explains NEPO with two animated samples on `/` (a path to a club or a company pulled out of a crowd of students, and a phone playing the app) and a sample path graph on `/how`. The samples use made-up students. It has no sign-up of its own; it links to the app's sign-in. |

Other documents:

- [docs/api.md](docs/api.md) lists every API route.
- [website/README.md](website/README.md) covers the website and its domain setup.
- [AGENTS.md](AGENTS.md) holds the Next.js version warning. This Next.js has breaking changes; read the
  guides in `node_modules/next/dist/docs/` before writing Next.js code.
- The look of the website and the app is direction "B · Paper" on the
  [NEPO redesign canvas](https://claude.ai/artifact/QTE6CFhRs2djpkxGsiXzz6): white, ink, one orange-red accent
  (`#D2440C`), Inter Tight headings, Inter text and JetBrains Mono labels. Both come in light and dark, with a
  Light / Dark / Match device switch (Match device, the default, follows the phone's or computer's setting):
  dark is the same design on a warm near-black (`#121211`) with light ink and the accent a step brighter
  (`#EE5A22`). The canvas is the visual reference (light only); its source files are in
  `design/redesign/project/`.

## Contents

1. [How it works, end to end](#1-how-it-works-end-to-end)
2. [Inside the app](#2-inside-the-app)
3. [Privacy rules](#3-privacy-rules)
4. [Run it locally](#4-run-it-locally)
5. [Deploy (Vercel + Neon)](#5-deploy-vercel--neon)
6. [Code layout and tests](#6-code-layout-and-tests)
7. [Known gaps](#7-known-gaps)

---

## 1. How it works, end to end

### The story

1. **Maya signs in** with her @yale.edu email: she types the 6-digit code NEPO emails her and, the first
   time, her NetID. Her name, college and class year come from the Yale directory, so she types nothing else.
2. **She adds friends.** She searches the directory for Jordan and Priya and adds them. Jordan accepts.
3. **She adds her clubs**, by pasting her LinkedIn URL, uploading LinkedIn's "Save to PDF" export, or
   typing them in. Background agents check each club against public sources and badge it "Verified",
   "Likely" or "Self-reported".
4. **She searches for YSIG.** The app shows two warm paths: Jordan, her friend, is a YSIG analyst; Priya is
   friends with Sam, who is on the YSIG board.
5. **She taps "Ask Jordan".** NEPO drafts a short message in her voice, which she can edit, switch between
   casual and polite, or regenerate.
6. **She sends it herself.** "Copy and open Messages" copies the draft and opens Messages on her phone;
   "Send through NEPO" puts the request in Jordan's NEPO inbox. NEPO never texts anyone.
7. **Jordan taps Accept** in the app (or declines, with no reason needed). Maya sees the answer under
   Intros.

### The moving parts

```mermaid
flowchart LR
    browser(["Student's browser"]) --> app["App<br/>Next.js + Postgres"]
    app -- "research agents<br/>web search" --> claude["Claude<br/>(Anthropic API)"]
    app -- "intro drafts" --> claude
    app -- "directory" --> yalies["Yalies API"]
    app -- "sign-in codes" --> resend["Resend<br/>(email)"]
    website["Website<br/>yalenepo.xyz"] -- "path graph<br/>(share token)" --> app
```

- **Everything lives in the app.** Every fact (who is friends with whom, who is in which club, who spent a
  summer at which company, what state an intro is in) is in the app's database.
- **One model, two jobs.** The app uses **Claude** with its web search and web fetch tools for background
  research (reading LinkedIn profiles, crawling club rosters, checking claims), and without tools to draft
  intro messages.
- **Mock mode.** The app runs without Yalies or Anthropic keys (`MOCK_EXTERNAL=1`), on fixtures.

---

## 2. Inside the app

Next.js (App Router), TypeScript, Postgres through Drizzle. One codebase serves the mobile-first UI and
the API. All business logic is in `src/server/` as plain functions; route handlers in `src/app/api/` only
parse, authorise and call them.

### 2.1 Identity

| Piece | How it works |
|---|---|
| **Sign-in** | By Yale email (`src/server/auth/emailLogin.ts`). The student enters an address, which must be exactly `name@yale.edu`; a 6-digit code is emailed through Resend (`RESEND_API_KEY`, sender `EMAIL_FROM`); it lasts 10 minutes and allows five tries. On a first sign-in they then enter their NetID, and the Yale directory (Yalies) entry for that NetID must carry the same email. If it does not, they are not let in, so nobody can claim someone else's NetID; this also excludes people who are not in the directory. Later sign-ins need only the code. NEPO does not store the address: codes and users are keyed by a keyed hash of it (`users.email_hash`). The session is an encrypted cookie (iron-session). Yale CAS is not used, because it needs Yale's permission. For local work, `DEV_LOGIN_ENABLED=1` adds a "sign in as NetID" box; it is always off in production. |
| **Demo sign-in** | For showing a deployed app without a Yale mailbox. Setting `DEMO_LOGIN_CODE` (8+ characters) adds a "Demo sign-in" box to the login page. With that code a visitor can sign in as one of the seeded demo students (`demo_maya`, `demo_jordan`, `demo_priya`) and as nobody else; real NetIDs stay behind email sign-in. Attempts are rate-limited. Unset the variable to switch it off. |
| **Public demo** | For showing NEPO as it would be if all of Yale used it. With `DEMO_PUBLIC=1`, the website's "Try the demo" link opens `/demo`, and pressing Start there signs the visitor in with no email (`src/server/auth/demo.ts`). Each visit gets its own throwaway student: a copy of the demo student Maya with her friends, under a new NetID (`directory_source = 'demo_visitor'`). The world around them is `pnpm db:seed --world` (`src/server/tasks/demoWorld.ts`): about 6,000 made-up students (`directory_source = 'demo_world'`) spread across the real clubs and companies, each with an account, a few clubs, perhaps a summer internship and two or three dozen friends, built from a fixed seed so every run gives the same world. A visitor sees only made-up students, never a real one and never another visitor; never reaches the Yale directory; cannot create a club or import LinkedIn; and never starts a research job. Their drafts are written by Claude up to 120 an hour across all visitors, then by a built-in template. Visits are rate-limited and deleted after a day by the cron. Every demo account sees a "Demo" banner. |
| **Profile** | On first sign-in, the person's name, college, class year and photo come from the [Yalies](https://yalies.io) directory API. The client drops the phone, address, birthday and friend data Yalies returns before anything is stored. |

### 2.2 The friend graph

You find people through the Yale directory and add them. A friendship is `pending` until the other person
accepts. People who aren't on NEPO yet can still be added; you get an invite link to send them yourself.
Your friend list is visible only to you.

### 2.3 The club graph

The hard part is knowing who is in which club. LinkedIn's API can't return someone's positions, and NEPO
never logs in to LinkedIn or scrapes it. So memberships come from four sources, each checked by
a Claude agent:

```
 LinkedIn URL ──► profileReader ──┐
                                  ├─► affiliations ─► resolveClub ─► membership (claimed)
 LinkedIn PDF ──► profileExtractor┘                                        │
 typed in by the student ────────────────────────────────────────► membershipValidator
                                                                           │
 rosterCrawler (per club) ──► names ─► matched to directory ─► memberships ◄┘
 personResearcher (per person) ─► affiliations ─► same path as above
```

| Agent | Web search | What it does |
|---|---|---|
| `profileReader` | yes | Tries to read a public LinkedIn page. If LinkedIn blocks it, it says so and the app asks for the PDF instead. |
| `profileExtractor` | no | Reads the text of an uploaded LinkedIn PDF. If the name on the PDF doesn't match the student, nothing is saved until they confirm it's them. The PDF text is discarded afterwards. |
| `membershipValidator` | yes | Checks one claim ("Maya is a YSIG analyst") against the club's site, Yale Connect and campus news. Returns `confirmed`, `likely`, `not_found` or `contradicted`, with evidence URLs. |
| `rosterCrawler` | yes | Finds a club's published board or member list and transcribes it. Names are matched to the directory, so one run can cover twenty people who never signed up. |
| `personResearcher` | yes | Looks up which clubs one directory person publicly belongs to. Runs when you add a non-user as a friend, or when a search finds few paths. |
| `introDrafter` | no | Writes the "can you intro me?" message in the app's Ask sheet, in a casual or polite tone. Fast, so it runs inline rather than as a job. |

All agents go through one function, `src/server/claude/runAgent.ts`, which calls the Anthropic Messages
API (`claude-opus-5-5` by default, set with `CLAUDE_MODEL`; `CLAUDE_MODEL_FAST` optionally sets a
different model for extraction and drafting). Research agents get Claude's server-side
`web_search` and `web_fetch` tools. Each agent must finish by calling a "submit" tool whose arguments are
validated with zod. **Any evidence URL that is not a page Claude actually retrieved or cited in that run is
removed**, and a verdict left with no evidence is downgraded. This is the main defence against invented
sources. Every call is logged in `agent_runs`, and `/admin` shows it.

If Claude's safety classifiers decline a request, the API reruns it on Anthropic's fallback model
(`fallbacks: "default"`); if that also declines, the job fails with the reason. One agent run is capped at
12 minutes.

**Membership statuses** decide what is shown and used:

| Status | Badge | Used in paths? |
|---|---|---|
| `verified` | green "Verified", with a link to the evidence | yes |
| `likely` | amber "Likely" | yes |
| `claimed` | grey "Self-reported" | yes |
| `disputed` | "Couldn't confirm", shown to the owner only | no |
| `unverified`, `rejected` | hidden | no |

Agent work runs as **jobs** in a Postgres-backed queue (`src/server/jobs/`): `linkedin_read`,
`linkedin_pdf`, `validate_membership`, `crawl_roster` and `research_person`. A job is tried up to 3 times
with backoff, duplicates are collapsed, and at most `ENRICH_MAX_JOBS_PER_HOUR` jobs run per hour. A job
whose runner died is put back after 20 minutes, and failed once its 3 attempts are used. A failed crawl or
research job can be queued again after an hour. Jobs run
right after the request that queued them, and the cron `/api/internal/jobs/tick` picks up anything left.

**Rate limits** (searches, friend adds, new clubs, intros, drafts, LinkedIn reads) are
counted in Postgres (`rate_limits`, `src/lib/rateLimit.ts`), so a limit holds across every server instance.
Only a hash of each key is stored.

**The club list** is `scripts/data/clubs.json`: 534 clubs and societies with a name, short name,
aliases, category, one-line description and link. It covers every Yale College registered student
organisation and club sports team in the public Yale Connect directory
(`yaleconnect.yale.edu/club_signup?view=all&group_type=…`, one page per category, because the single
"all" page stops at about 1,000 groups), with descriptions summarised from each group's mission there.
Graduate and professional school groups, offices and varsity teams are left out. A few publications,
which are not registered there, come from Yale's student-publications page. The senior ("secret")
societies are deliberately not listed, and nobody can add one: `src/server/clubs/blocked.ts` refuses
their names wherever a club would be created. It holds organisations only, never people. `pnpm db:seed --clubs` loads it into
whatever database `DATABASE_URL` points at and can be re-run safely.

**Clubs that students add.** A student whose club is not listed types its name under Me and chooses
"Add as a new club" (a LinkedIn import or research can also name a club for the first time). The club is
created as `unreviewed`: the student is in it straight away, anyone else who types the same name joins
the same club, but it appears in the Clubs list and the search box only for the people in it. An admin
checks it at `/admin` under "Clubs to check" (the Me page shows admins how many are waiting). Each card
says who added it and how, whether the roster search found a site, links to search the web and Yale
Connect for it, and existing clubs with a similar name. The admin then does one of three things:
**approve** (optionally correcting the name, short name, category, website and description), which lists
it for everyone; **merge** it into a club NEPO already has, which moves its members there and keeps the
name as an alias; or **reject** it, which hides it and drops the memberships claimed in it.

**Summer work** is in `summer_experiences`, one row per student and employer, loaded from the Yale career
office's summer peer list (students add themselves to that list so classmates can ask about the work).
`pnpm import:summer <file.csv> --year 2025` reads the list saved as CSV. NEPO stores no emails, so it
looks each row's Yale email up in the Yale directory (Yalies) to find the NetID, saves the person the way
every directory person is saved, keeps the employer, industry, kind of role and city, and drops the email,
major and class year. Rows with no employer, for people not in the directory, or for hidden people are
skipped; hiding or
deleting an account removes that person's rows. The list itself holds names and emails: it is gitignored and must never be
committed, because the GitHub repository is public.

**Companies work like clubs.** After an import, `syncEmployers` (also `pnpm sync:employers`) turns every
employer into an organisation in the `clubs` table with `kind = 'employer'`, and gives each listed student
who was there a membership in it (`source = 'ocs_peer_list'`, status `claimed` because the student
reported it, title such as "Summer intern, 2025"). From there everything a club has applies unchanged:
search, path finding, the organisation page, drafts, intros and the inbox. The differences are deliberate
and small:

- Wording. A "why" sentence reads "Jordan is your friend and interned at Amazon in summer 2025", and the
  draft asks what the work was like and how they got it, never for a referral.
- No research. Employers are never roster-crawled and never trigger friend research.
- Descriptions. Each company page opens with one line saying what the organisation is, as a club page
  does. The lines live in `scripts/data/employers.json` (written once from a web search of each name)
  and `syncEmployers` copies them onto the companies. An employer that could not be identified, or that
  names a private person, has no line.
- People are not companies. Some students typed a professor's or supervisor's name as their employer,
  and a couple typed a sentence saying they had no employer. Those entries are listed in `scripts/data/hidden-employers.json` and `syncEmployers` skips them, so they
  get no page and no internship links. The repository is public, so the file holds a SHA-256 fingerprint
  of each employer key (`employerFingerprint`), never the name.
- Clubs stay clubs. Resolving a typed or LinkedIn club name only matches `kind = 'club'`; only a path
  search matches both. The Clubs screen has a separate Companies list, nobody can add themselves to an
  employer, and summer work does not appear under "My clubs".
- Spelling variants of one employer ("Acme Inc.", "The Acme") share one organisation.

### 2.4 Path finding

`src/server/paths/findPaths.ts`. Given a requester R and a club or company C (a company is an organisation
with `kind = 'employer'`, section 2.3, and a summer there counts as membership):

- **1-hop:** a friend F who is a visible member of C. This includes someone R added who hasn't accepted
  yet, but only for R's own search, because R sends that message themselves.
- **2-hop:** a confirmed friend F (who allows it via `share_connections`) with a confirmed friend T who is
  in C.
- **2-hop, shared club:** F and T are both verified members of some other small club (40 or fewer known
  members).
- **Excluded:** hidden people, anyone who turned off `allow_as_connector`, and a connector who declined an
  intro from R for this club in the last 30 days. If R is already in C, the result is empty with
  `already_member`.

**Scoring** (`src/server/paths/score.ts`, all weights in one constant):

```
score = tie × link × confidence × load + affinity          (clamped to 0–1)
```

| Factor | Values |
|---|---|
| tie (R to F) | confirmed friend 1.0, one-sided add 0.6 |
| link, 1-hop | F is board 1.0, member 0.9, alum 0.6 |
| link, 2-hop | 0.6 via a friend (0.35 via a shared club) × T is board 1.0, member 0.8 |
| confidence | verified 1.0, likely 0.8, self-reported 0.7 |
| load | 0.8 if F already has 3+ intros waiting, else 1.0 |
| affinity | +0.03 same college, +0.03 same class year |

*Example:* Jordan is Maya's confirmed friend and a verified YSIG member, in the same college but a
different year: 1.0 × 0.9 × 1.0 × 1.0 + 0.03 = **0.93**.

Each result carries a `why` sentence built from a template, not a model, so it is instant and never wrong
about the facts: *"Jordan is your friend and a YSIG Analyst (confirmed on the club's site)."*

A search is saved (`path_searches`), and if results are thin it queues a roster crawl or friend research.
`pending_research: true` tells the caller to ask again in a minute.

### 2.5 Intros

`src/server/intros/service.ts` is the only code that writes intros.

```
drafted ──► sent ──► accepted ──► completed
   │         │ └───► declined   (requester sees only "not right now")
   │         └─────► cancelled
   ├──► cancelled
   └──► accepted / declined     (the requester sent the text themselves and the connector opened the link)
```

- Each change checks the status it is leaving, so a cancel and an answer arriving together cannot both win.
- **One open ask per person and club.** While a request to a connector is unanswered, a second one for the
  same club is refused. A new draft replaces an older draft.
- **A saved search is a snapshot.** When an intro is drafted, created or sent, the app checks again that
  the connector is still listed, still allows being a connector, and is still the requester's friend.

- An intro is created from a saved search, so the connector and target always come from the path NEPO
  found, never from the caller's word alone.
- **The app drafts; the student sends.** `POST /api/intros/draft` returns the drafted message. The Ask
  sheet then either copies it and opens Messages on the student's own phone, or marks the intro sent so it
  shows in the connector's NEPO inbox. The app sends no text, email or push notification.
- The connector answers in their inbox or at the link `/i/{token}` (they must sign in as themselves).
- **Declining needs no reason**, and the requester never sees one.
- The requester sees the answer in the app, under Intros.

### 2.6 Screens

Mobile-first. Phones get a bottom tab bar and wide screens (1024px and up) a sidebar, with the same five
sections: **Home** (one search for clubs and companies, recent searches, pending requests), **Friends**,
**Clubs** (with a separate Companies list), **Intros** (incoming and outgoing) and **Me** (LinkedIn, clubs,
privacy toggles, appearance, delete account). There is also three-step onboarding, path results with an Ask sheet, `/i/{token}` for connectors,
and `/admin` (clubs to check, job queue, agent runs, roster names to match). On wide screens the Ask sheet opens as a panel on
the right. The app is light or dark (the Paper look in both; colours are tokens in `src/app/globals.css`, so
components never hard-code a colour). **Appearance** on the Me page offers Light, Dark or Match device, the
default, which follows the device's setting. The choice is a `nepo-theme` cookie set in the browser (it holds
only `light` or `dark`; no API route reads or writes it), and the root layout renders it as `data-theme` on
`<html>`, so the page has the right colours from the first paint. Fonts are self-hosted through `next/font`, so
browsers make no requests to Google. It can be installed as a PWA.

---

## 3. Privacy rules

NEPO stores who knows whom and researches students who haven't signed up, so these rules are requirements.
They are tested in `tests/unit/privacy*.test.ts`, `jobs.test.ts` and `regressions.test.ts`.

1. **Yale only.** Every page and API route needs a signed-in session or the cron secret. The
   exceptions are sign-in, the public demo's entrance and the token-gated graph endpoint. A test fails the
   build if a route skips its guard. The real and the made-up worlds never mix: a real viewer never sees a
   demo person, and a visitor to the public demo never sees a real one (`visiblePerson`).
2. **Minimal data on non-users:** name, college, year, photo, club memberships with evidence, and summer
   work from the career office's peer list (employer, industry, kind of role, city). Never shown or newly
   stored: their major, email or phone.
3. **Public sources for research.** No LinkedIn login, cookies or headless browser. The one source that is
   not public is the career office's summer peer list, which the owner downloads and imports by hand.
4. **Evidence or nothing.** A non-user's club membership exists only with a cited evidence URL. Summer
   work is the one exception: its source is the career office's list the student put themselves on.
5. **Opt-out that sticks.** "Hide me from NEPO" removes you from search, paths, graphs and research.
6. **Friend lists stay private.** A path reveals one friendship at a time, only to that person's friends,
   and only if they allow it.
7. **Nobody is contacted by NEPO.** The app never sends a message itself. It drafts; the requester sends
   the message from their own phone, or leaves it in the connector's NEPO inbox.
8. **Connectors are in control.** Declining is one tap, needs no reason, and shows the
   requester only "not right now".
9. **Uploads are transient.** PDF text is parsed in memory and removed when the job finishes.
10. **Agent inputs are data.** Fetched text is wrapped in tags and treated as content, not instructions.
11. **Logs** contain no phone numbers, PDF text or tokens.
12. **Deletion** works from `/me`.

Before opening NEPO to students at large, check the Yalies API terms and Yale's policies on directory data.

---

## 4. Run it locally

### 4.1 The app

Needs Node 22+ and pnpm. No database install and no API keys: by default the app uses an embedded
Postgres (PGlite) in `.data/`, and Yalies and Claude are mocked.

```bash
pnpm install
cp .env.example .env.local     # defaults work as they are
pnpm db:migrate                # create the schema
pnpm db:seed                   # the club list and the demo people
pnpm dev                       # http://localhost:3000
```

Sign in with the development box as `demo_maya` (also `demo_jordan`, `demo_priya`) and search for YSIG:
Jordan is the first path, Priya through Sam the second. Any other NetID in
`tests/fixtures/yalies/people.json` (for example `bo107`) signs in as a new student and goes through
onboarding.

For real data, set `MOCK_EXTERNAL=0` and fill in `YALIES_API_KEY` (then run `pnpm sync:directory` once),
and `ANTHROPIC_API_KEY` (`CLAUDE_MODEL` defaults to `claude-opus-5-5`).

### 4.2 The website

```bash
cd website && npm install && npm run dev    # http://localhost:4321
```

### 4.3 Commands (app)

| Command | What it does |
|---|---|
| `pnpm dev` | App on :3000 |
| `pnpm db:migrate`, `pnpm db:seed` | Schema; clubs and demo data (`--clubs` loads only the clubs, `--world` builds the public demo's 6,000 made-up students, `--world --purge` removes them, `--purge` removes every demo person) |
| `pnpm worker` | Job loop for agent jobs |
| `pnpm sync:directory` | Bulk-import Yale College from Yalies |
| `pnpm import:summer <file.csv> --year 2025` | Load the career office's summer peer list and rebuild companies (see section 2.3) |
| `pnpm sync:employers` | Rebuild companies and internship links from the stored summer work |
| `pnpm crawl:clubs` | Queue a roster crawl for every club (`--force` ignores the 14-day TTL) |
| `pnpm test`, `pnpm test:e2e` | Unit/integration tests; Playwright run of the demo |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Checks and production build |
| `pnpm db:generate` | Generate a migration after changing `src/server/db/schema.ts` |

While `pnpm dev` holds the embedded database, the scripts automatically run through the dev server instead.

---

## 5. Deploy (Vercel + Neon)

`vercel.json` deploys both parts as **services in one Vercel project**:

| Requests | Go to |
|---|---|
| any path on `yalenepo.xyz` / `www.yalenepo.xyz` | the website (`website/`) |
| everything else (e.g. the `*.vercel.app` domain) | the app |

The cron calls `/api/internal/jobs/tick` once a day at 09:00 UTC, because the Hobby plan allows only daily
crons. On a paid plan you can set it back to every minute.

**Steps**

1. Create a Neon database. Run `pnpm db:migrate` (and `pnpm db:seed` for demo data) against it from your
   machine with `DATABASE_URL` set to its `postgres://` URL.
2. In the Vercel project, import the repo with **Root Directory** left at the repo root.
3. Set the environment variables below, then deploy.

| Part | Variables |
|---|---|
| App | `DATABASE_URL` (Neon), `APP_URL` (the app's https origin), `RESEND_API_KEY` (set by the Vercel Resend integration), optionally `EMAIL_FROM`, `SESSION_SECRET` (32+ random characters), `CRON_SECRET`, `ADMIN_NETIDS`, `YALIES_API_KEY`, `ANTHROPIC_API_KEY`, optionally `CLAUDE_MODEL`, `MOCK_EXTERNAL=0`, `WEBSITE_ORIGIN=https://yalenepo.xyz`. `DEMO_PUBLIC=1` opens the public demo (run `pnpm db:seed --world` against the database first). Leave `DEV_LOGIN_ENABLED` unset. For a demo without a Yale mailbox, set `DEMO_LOGIN_CODE` and run `pnpm db:seed` against the database (section 2.1). With `NODE_ENV=production` the app refuses to run on the example secrets from `.env.example`, on secrets that are too short, or with a non-https `APP_URL`. |
| Website | `PUBLIC_APP_URL` (the app's origin), optionally `PUBLIC_GRAPH_SHARE_TOKEN`. |

**Production today.** One Vercel project (`website`, team `spectral6`) deploys from the `main` branch:
the app at `app.yalenepo.xyz` and the website at `yalenepo.xyz`. The database is Neon. Migrations are never
run by a deploy; someone runs `pnpm db:migrate` against the production `DATABASE_URL`.

Every migration in `drizzle/` up to `0005_email_signin` has been applied to production. The production
database holds the 534 clubs, the summer 2025 peer list (about 750 companies, 686 of them with a
description) and the directory people those rows needed. Sign-in codes are sent through Resend from
`signin@yalenepo.xyz`; the domain is verified there, and its DNS is at Porkbun, not Vercel.

The public demo is on (`DEMO_PUBLIC=1`): the production database also holds the demo world's 6,000
made-up students, and the website links to `app.yalenepo.xyz/demo`. To switch it off, unset `DEMO_PUBLIC`
and redeploy; `pnpm db:seed --world --purge` removes the made-up students. After the club list changes,
run `pnpm db:seed --world` again so the made-up students are spread over the current clubs.

`DEMO_LOGIN_CODE` is not set in production, so the coded demo sign-in is off there. `ADMIN_NETIDS` holds
the owner's NetID only; that person checks the clubs students add (section 2.3). An environment variable
changed in Vercel takes effect on the next deployment.

---

## 6. Code layout and tests

```
src/
  app/(app)/…            signed-in screens          app/api/…   route handlers (thin)
  server/
    api/route.ts         route wrappers: appRoute, adminRoute, cronRoute, publicRoute
    auth/  yalies/       email sign-in, sessions, guards; the directory client
    friends/ memberships/ clubs/ people/
    paths/               findPaths, score (weights), explain (why sentences)
    intros/service.ts    the only writer for intros; drafts the ask
    agents/ claude/ jobs/  Claude agents and prompts, runAgent, the job queue
    privacy/             visibility and log redaction
  components/            UI
website/src/             Astro pages (/ and /how), the two animated samples, the sample graph
drizzle/                 SQL migrations
tests/                   app tests (Vitest, in-memory Postgres, no network) and Playwright e2e
```

| Suite | Command | Covers |
|---|---|---|
| App | `pnpm test` | Path finding and scoring cases, every privacy rule, memberships, jobs and agents with fixtures, the App API, email sign-in |
| App e2e | `pnpm test:e2e` | The demo story in a phone-sized browser |

---

## 7. Known gaps

- **Not yet tried with real credentials:** the Claude research agents (the app has only run
  in mock mode), and the "Copy and open Messages" `sms:` link on a real iPhone. Yalies has been checked
  against the live API.
- **Nothing tells the requester an answer has arrived.** They find out when they next open the app.
  Solving this must not break the rule that NEPO sends no messages.
- **Phone numbers used in an earlier demo are still in git history.** They are gone from the code; removing
  them from history needs a history rewrite and a force-push.
- **Email sign-in has not been tried end to end with a real Yale mailbox.** The sending domain is verified
  and the code paths are tested, but nobody has yet received a code and signed in on production. The
  NetID step needs a working `YALIES_API_KEY` in Vercel.
- **Seeded demo accounts can see real students.** The three accounts behind `DEMO_LOGIN_CODE` (Maya,
  Jordan, Priya) are shown every listed person, real ones included. Only visitors to the public demo are
  held to made-up students. `DEMO_LOGIN_CODE` is unset in production for that reason; keep it that way.
- **Nothing tells the admin a club is waiting to be checked.** The count appears on their Me page when
  they next open the app. Until then the club stays visible only to the people in it.
- **A rejected or merged club's name can be typed again.** Typing a merged name leads to the club it was
  merged into, but typing a rejected name creates a new club to check.
- **People outside the Yale College directory cannot sign in**, because their NetID cannot be confirmed.
- **The cron runs once a day** on the current Vercel plan, so jobs that are not picked up right after
  their request can wait until 09:00 UTC.
