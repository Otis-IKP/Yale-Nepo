# NEPO

**Warm introductions for Yale students.** Tell NEPO which club you want to join or which company you want
to hear about. It finds the friend best placed to help, explains why, and drafts the message for you to
send.

**[Try the live demo](https://app.yalenepo.xyz/demo)** · [Website](https://yalenepo.xyz) · [App](https://app.yalenepo.xyz) · [How it works in detail](PROJECT.md)

<p align="center">
  <img src="docs/screenshots/home.png" alt="Home screen asking which club or company you are aiming for" width="250">
  <img src="docs/screenshots/paths.png" alt="Search results for YSIG showing two friends who can help, best first" width="250">
  <img src="docs/screenshots/ask.png" alt="A drafted message to a friend, with buttons to copy it or send it through NEPO" width="250">
</p>
<p align="center"><sub>Search, the warm paths, and the drafted ask. The students shown are made up.</sub></p>

## Try it

**[app.yalenepo.xyz/demo](https://app.yalenepo.xyz/demo)** opens the real app with no sign-in. You are Maya, a
sophomore with a few dozen friends, on a campus of 6,000 students who all use NEPO. Search any club or
company, see who can get you in, and have the ask drafted.

Every student in the demo is made up; the clubs and companies are real. Try "YSIG", "the Dramat" or
"Bain".

## The problem

Getting into a selective club, or learning what a summer at a company was really like, usually comes down
to knowing someone. Most students do know someone, or know someone who does. They just can't see it:
nobody has a map of which friend is in which club, or which friend of a friend interned where.

## What NEPO does

1. **You sign in with your Yale email.** Your name, college and class year come from the Yale directory.
2. **You add your friends and your clubs.** If your club isn't listed, you add it; it appears for everyone
   once it has been checked.
3. **You search for a club or a company**, for example "YSIG" or "Goldman Sachs".
4. **NEPO shows the warm paths.** "Jordan is your friend and a YSIG analyst." "Priya is friends with Sam,
   who is on the YSIG board."
5. **NEPO drafts the ask** in your voice, casual or polite. You can edit it.

## What is in it today

| | |
|---|---|
| Clubs and societies | 534, every Yale College organisation on Yale Connect, each with a description |
| Companies | About 750, built from the summer work Yale students shared with the career office |
| Sign-in | A 6-digit code emailed to an `@yale.edu` address, then a NetID checked against the Yale directory |
| Live demo | [A made-up campus of 6,000 students](https://app.yalenepo.xyz/demo), open to anyone, showing only invented people |
| Adding a club | A student can add a club that isn't listed. It shows only to its members until an admin confirms it exists, then to everyone |
| Tests | 207 automated tests, including one for every privacy rule |

## Design decisions worth a look

**Facts come from code, not from the model.** Who knows whom, who is in which club and why a path was
chosen are computed from the database and written from templates. An AI modelresearches public sources, and drafts the message.

**Invented sources are stripped out.** Research agents check a membership claim against public pages.
Any evidence link that the model did not actually retrieve in that run is removed, and a verdict left with
no evidence is downgraded.

**Paths are ranked, and the ranking is explainable.** Each path gets a score from how close the friend is,
their role in the club, how well the membership is confirmed, and how many requests they already have
waiting. All the weights sit in one place.

**Privacy is tested, not promised.** The app holds a friend graph and looks up students who have not
signed up, so the rules are strict and each is enforced by a test:

- Friend lists are private. A path reveals one friendship at a time, and only if that friend allows it.
- No email addresses, phone numbers or majors are stored. A returning user is recognised by a one-way
  fingerprint of their email.
- One tap hides you from search, paths and research.
- Declining an intro needs no reason, and the requester never sees one.

## How it is built

```mermaid
flowchart LR
    browser(["Student's browser"]) --> app["App<br/>Next.js + Postgres"]
    app -- "research and drafts" --> claude["Claude"]
    app -- "directory" --> yalies["Yale directory<br/>(Yalies API)"]
    app -- "sign-in codes" --> resend["Resend"]
```

| Layer | Choice |
|---|---|
| App | Next.js (App Router), TypeScript, React |
| Data | Postgres (Neon) through Drizzle ORM |
| AI | Claude, through the Anthropic API, with web search for research |
| Background work | A job queue in Postgres with retries, de-duplication and an hourly cap |
| Website | Astro, static |
| Hosting | Vercel, app and website in one project |
| Tests | Vitest on an in-memory Postgres, Playwright for the end-to-end story |

All business logic is plain functions in `src/server/`. API routes only parse the request, check who is
asking, and call them.

## Run it yourself

Needs Node 22+ and pnpm. No database to install and no API keys: it runs on an embedded Postgres with the
directory and Claude mocked.

```bash
pnpm install
cp .env.example .env.local
pnpm db:migrate && pnpm db:seed
pnpm dev            # http://localhost:3000
```

Sign in as `demo_maya` and search for "YSIG" to see two paths, then tap **Ask Jordan** to see a draft.

```bash
pnpm test           # unit and integration tests
pnpm test:e2e       # the story above, in a phone-sized browser
```

## Where to look in the code

| If you want to see | Open |
|---|---|
| How a path is found and ranked | `src/server/paths/findPaths.ts`, `src/server/paths/score.ts` |
| How AI output is checked | `src/server/claude/runAgent.ts` |
| The privacy tests | `tests/unit/privacy.test.ts`, `tests/unit/privacy.routes.test.ts` |
| Email sign-in | `src/server/auth/emailLogin.ts` |
| The full design, rule by rule | [PROJECT.md](PROJECT.md) |

## What is next

- Open sign-in to a first group of students and learn from real use.
- Tell a requester when their friend has answered, without NEPO sending messages itself.
- Run the research agents on real clubs at scale; so far they have run on fixtures.
