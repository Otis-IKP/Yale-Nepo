import { PUBLIC_APP_URL, PUBLIC_GRAPH_SHARE_TOKEN } from "astro:env/client";

/** The app's origin without a trailing slash, or null until the app is deployed. */
export const appUrl: string | null = PUBLIC_APP_URL?.trim() ? PUBLIC_APP_URL.trim().replace(/\/+$/, "") : null;

export const graphShareToken: string | null = PUBLIC_GRAPH_SHARE_TOKEN?.trim() || null;

export const loginUrl = appUrl ? `${appUrl}/login` : null;
/** The public demo: the app with a made-up student body, no sign-in. */
export const demoUrl = appUrl ? `${appUrl}/demo` : null;
export const appPrivacyUrl = appUrl ? `${appUrl}/privacy` : null;
