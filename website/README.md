# Yale NEPO website

The marketing site at **https://yalenepo.xyz**. Two pages: a short welcome page (`/`) and a longer
"how it works" page (`/how`). Sign-in, friends, clubs and companies, drafting and the inbox live in the app.

Built with [Astro](https://docs.astro.build) as a static site and hosted on Vercel.

## Run it

Needs Node 22.23 or newer. This folder uses npm and has its own `package.json`, separate from the app in
the repo root.

```bash
cd website
npm install
npm run dev        # http://localhost:4321
npm run build      # type-checks, then writes the static site to dist/
npm run preview    # serves dist/
```

## Settings

All optional. Copy `.env.example` to `.env` for local work (it is gitignored). On Vercel, set the same names
under Project → Settings → Environment Variables.

| Variable | What it does |
| --- | --- |
| `PUBLIC_APP_URL` | The app's origin, for example `https://app.yalenepo.xyz`. When set, the site shows "Sign in" and "Sign in with Yale" links to `{PUBLIC_APP_URL}/login`, plus a link to the app's privacy page. Leave it empty until the app is deployed. |
| `PUBLIC_GRAPH_SHARE_TOKEN` | A path share token from the app. With `PUBLIC_APP_URL`, the graph on `/how` loads that real path instead of the sample. |

These values are baked in at build time, so redeploy after changing them.

**Showing a real path.** In the app, run a search and press "Share this path", which calls
`POST /api/paths/{searchId}/share`. Copy the token into `PUBLIC_GRAPH_SHARE_TOKEN` and redeploy. The page
fetches `GET {PUBLIC_APP_URL}/api/public/graph/{token}` in the browser, so the app must set
`WEBSITE_ORIGIN=https://yalenepo.xyz` for CORS. Tokens expire after 24 hours; when one fails, the page
quietly keeps the sample graph.

## Deploy on Vercel with yalenepo.xyz

The site is the `website` service in the repo-root `vercel.json`, deployed in the same Vercel project as the
app. Requests whose host is `yalenepo.xyz` or `www.yalenepo.xyz` go to this site; every other host
goes to the app.

1. In Vercel, choose **Add New → Project** and import `Otis-IKP/Grokathon`. Leave **Root Directory** at the
   repo root; `vercel.json` defines the services.
2. Add any environment variables from the table above, then deploy. `PUBLIC_APP_URL` is the app's own domain,
   not `yalenepo.xyz`.
3. Under **Settings → Domains**, add `yalenepo.xyz` and `www.yalenepo.xyz` (plus the app's domain), and choose
   to redirect `www` to the apex.
4. At your domain registrar, create the DNS records Vercel shows on that page. Usually that is an `A` record
   for `yalenepo.xyz` pointing to `76.76.21.21`, and a `CNAME` for `www` pointing to `cname.vercel-dns.com`.
   Alternatively, switch the domain's nameservers to Vercel's. HTTPS certificates are issued automatically
   once DNS resolves.

The canonical URLs and the social preview image already use `https://yalenepo.xyz` (`site` in
`astro.config.mjs`).

## Design

The site follows direction B · Paper from the redesign canvas (sources in `design/redesign/project/` at the
repo root): a white page, ink type, one orange-red accent (`#D2440C`), Inter Tight for headlines, Inter for
text and JetBrains Mono for small labels. The fonts are self-hosted through Fontsource, so the site makes no
requests to Google Fonts.

The site comes in light and dark. Dark is the same design on a warm near-black (`#121211`) with light ink and
the accent a step brighter (`#EE5A22`) so text on it still reads. Every colour is a token in
`src/styles/global.css`, set once for light and once under `:root[data-theme="dark"]`; components use only
`var(--…)`, never a hex value, so they switch with it.

A switch in the header (and under Menu on phones) offers Light, Dark or Match device, the default, which
follows the device's setting. The choice is kept in the browser's `localStorage` (`nepo-theme`), separate
from the app's own setting, which lives on the app's Me page. A small inline script in the `<head>` of
`src/layouts/Base.astro` sets `data-theme` on `<html>` before the page paints, follows the device when the
choice is Match device, and keeps other open tabs in step. Without JavaScript the site stays light and the
switch is hidden. The favicon follows the device's setting.

| Piece | Where |
| --- | --- |
| Colours (light and dark), type and shared classes | `src/styles/global.css` |
| Light / Dark / Match device switch | `src/components/ThemeSwitch.astro`, applied by the inline script in `src/layouts/Base.astro` |
| Header with the "nepo" wordmark, phone menu and footer | `src/layouts/Base.astro`, `src/components/Logo.astro` |
| `/`: hero, campus constellation, How it works, Why this friend, Privacy, sign-in | `src/pages/index.astro` |
| Campus constellation: a field of dots that pulls a path to a club or a company together | `src/components/Constellation.astro`, geometry in `src/lib/constellation.ts` |
| Phone flow: a phone that plays search, paths, the draft and sending | `src/components/PhoneFlow.astro` |
| `/how`: what a student does, the Maya → YSIG sample graph, club and company data sources, privacy | `src/pages/how.astro`, `src/components/Graph.astro` |
| `PUBLIC_APP_URL`, `PUBLIC_GRAPH_SHARE_TOKEN` | Declared with `astro:env` in `astro.config.mjs`, read in `src/lib/config.ts` |
| No sign-up form | Correct. The main action is "Sign in with Yale", which appears once `PUBLIC_APP_URL` is set; until then the button is "How it works". |

Both motion pieces are drawn on the server first, so they read without JavaScript. In the browser they
animate only while on screen, and with "reduce motion" switched on they show a finished state and never
move by themselves. The people in them (Maya, Jordan, Priya, Ana, Sam, Theo) are made up; their sentences
follow the app's templates in `src/server/paths/explain.ts`, including the company one ("interned at … in
summer 2025").

The graph draws in two layouts from one function: a wide one for desktop and a stacked one for phones.
The same code renders the sample at build time and redraws a live path in the browser.

## Social image

`public/images/yale-harkness.jpg` is used only as the link-preview image (`og:image`); it is not shown on the
pages. It is public domain, from Wikimedia Commons:
[Harkness Tower from Old Campus](https://commons.wikimedia.org/wiki/File:Harkness_Tower_Canopy_Highsmith.jpg),
by Carol M. Highsmith, Library of Congress (`highsm.19222`).

The footer says the site is a student project, not affiliated with or endorsed by Yale University.
