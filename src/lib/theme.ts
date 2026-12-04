/**
 * Light, dark or match the device. The choice is a plain display preference kept in a cookie in the student's
 * own browser, so the server can render the right colours on the first paint. It holds nothing about the
 * person, and no API route reads or writes it: the switch on the Me page sets it in the browser.
 */

export const THEME_COOKIE = "nepo-theme";

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match device" },
];

/** Anything other than "light" or "dark" (a missing or odd cookie) means match the device. */
export function parseTheme(value: string | null | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** The data-theme attribute for <html>: set for an explicit choice, left off to follow the device. */
export function themeAttribute(choice: ThemeChoice): "light" | "dark" | undefined {
  return choice === "system" ? undefined : choice;
}

/** A Set-Cookie style string for document.cookie. "system" clears the cookie. */
export function themeCookie(choice: ThemeChoice, secure: boolean): string {
  const tail = `; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
  return choice === "system" ? `${THEME_COOKIE}=${tail}; Max-Age=0` : `${THEME_COOKIE}=${choice}${tail}; Max-Age=31536000`;
}

export const THEME_COLORS = { light: "#ffffff", dark: "#121211" } as const;
