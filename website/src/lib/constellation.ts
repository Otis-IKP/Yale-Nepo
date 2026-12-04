/**
 * The campus constellation on the welcome page: a field of dots, one per student, out of which a path
 * to a club or a company pulls together. Pure geometry, shared by the server render (no JavaScript) and the browser script.
 * Maya, Jordan, Priya, Ana, Sam and Theo are made-up students; the sentences follow the app's
 * templates in src/server/paths/explain.ts.
 */

export type Layout = "wide" | "tall";

/** One pickable target: a club, or a company students spent a summer at. */
export type Club = {
  short: string;
  kind: "club" | "company";
  /** Indices into NAMES: who the path runs through, starting with "You". */
  chain: number[];
  badge: "Verified" | "Likely" | "Self-reported";
  why: string;
};

export const NAMES = ["You", "Jordan L.", "Priya K.", "Ana M.", "Sam W.", "Theo R."];

/** Home positions of the named students, as fractions of the field. */
const HOMES: [number, number][] = [
  [0.2, 0.62],
  [0.42, 0.24],
  [0.34, 0.78],
  [0.58, 0.84],
  [0.66, 0.36],
  [0.8, 0.7],
];

export const CLUBS: Club[] = [
  {
    short: "YSIG",
    kind: "club",
    chain: [0, 1],
    badge: "Verified",
    why: "Jordan is your friend and a YSIG analyst (confirmed on the club’s site).",
  },
  {
    short: "YPU",
    kind: "club",
    chain: [0, 2, 5],
    badge: "Likely",
    why: "Priya is your friend and is friends with Theo Russo, a YPU member.",
  },
  {
    short: "YDN",
    kind: "club",
    chain: [0, 3],
    badge: "Self-reported",
    why: "You added Ana, who is a YDN board member (self-reported).",
  },
  {
    // Companies come from the career office's summer list, so they show as self-reported.
    short: "Amazon",
    kind: "company",
    chain: [0, 4],
    badge: "Self-reported",
    why: "Sam is your friend and interned at Amazon in summer 2025.",
  },
];

/** The heading over the field, worded like the app's results page. */
export function headText(c: Club): string {
  return c.kind === "company" ? `Who you know at ${c.short}` : `Your way into ${c.short}`;
}

/** Width of the orange label at the end of the path, so longer names still fit. */
export function nodeWidth(c: Club): number {
  return Math.max(64, Math.round(c.short.length * 8.2 + 22));
}

export const BADGE_CLASS: Record<Club["badge"], string> = {
  Verified: "badge-verified",
  Likely: "badge-likely",
  "Self-reported": "badge-self",
};

export function size(layout: Layout): { w: number; h: number; n: number } {
  return layout === "tall" ? { w: 360, h: 520, n: 46 } : { w: 1200, h: 520, n: 88 };
}

function rnd(i: number): number {
  const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}

export type Dot = { hx: number; hy: number; r: number; named: boolean };

export function dots(layout: Layout): Dot[] {
  const { w, h, n } = size(layout);
  const out: Dot[] = [];
  for (let i = 0; i < n; i++) {
    const named = i < HOMES.length;
    let hx = named ? HOMES[i][0] * w : 16 + rnd(i) * (w - 32);
    let hy = named ? HOMES[i][1] * h : 16 + rnd(i + 500) * (h - 32);
    if (layout === "tall" && named) {
      hx = HOMES[i][1] * w;
      hy = HOMES[i][0] * h;
    }
    const r = i === 0 ? 7 : named ? 4.2 : 2.2 + rnd(i + 900) * 2;
    out.push({ hx, hy, r, named });
  }
  return out;
}

/** Where the k-th of n path stops sits: an arc from "You" to the club. */
export function slot(layout: Layout, k: number, n: number): [number, number] {
  const u = n > 1 ? k / (n - 1) : 0;
  return layout === "tall"
    ? [180 + Math.sin(Math.PI * u) * 80, 70 + u * 380]
    : [170 + u * 860, 270 - Math.sin(Math.PI * u) * 90];
}

/** How far a dot that is not on the path moves aside to make room for it. */
export function makeRoom(layout: Layout, x: number, y: number): [number, number] {
  const clamp = (u: number) => Math.max(0, Math.min(1, u));
  if (layout === "tall") {
    if (y < 50 || y > 470) return [0, 0];
    const d = x - (180 + Math.sin(Math.PI * clamp((y - 70) / 380)) * 80);
    return Math.abs(d) < 70 ? [Math.sign(d || 1) * (70 - Math.abs(d)) * 0.9, 0] : [0, 0];
  }
  if (x < 140 || x > 1060) return [0, 0];
  const d = y - (270 - Math.sin(Math.PI * clamp((x - 170) / 860)) * 90);
  return Math.abs(d) < 70 ? [0, Math.sign(d || 1) * (70 - Math.abs(d)) * 0.9] : [0, 0];
}

export type Placed = {
  x: number;
  y: number;
  r: number;
  inChain: boolean;
  me: boolean;
  label: string;
  showLabel: boolean;
};

/** Every dot's resting position for a chosen club (or none). */
export function place(layout: Layout, club: Club | null): Placed[] {
  const n = club ? club.chain.length + 1 : 0;
  return dots(layout).map((d, i) => {
    const k = club ? club.chain.indexOf(i) : -1;
    const inChain = k >= 0;
    let x = d.hx;
    let y = d.hy;
    if (inChain) [x, y] = slot(layout, k, n);
    else {
      const [dx, dy] = makeRoom(layout, x, y);
      x += dx;
      y += dy;
    }
    const me = i === 0;
    return {
      x,
      y,
      r: me ? 7 : inChain ? 6 : d.r,
      inChain,
      me,
      label: d.named ? NAMES[i] : "",
      showLabel: inChain || (me && !club),
    };
  });
}

export function pathD(layout: Layout, club: Club): string {
  const n = club.chain.length + 1;
  const pts = Array.from({ length: n }, (_, k) => slot(layout, k, n));
  return "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
}

export function chainText(club: Club): string {
  return club.chain.map((i) => NAMES[i]).join(" → ") + " → " + club.short;
}
