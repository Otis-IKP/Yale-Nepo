import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { THEME_COLORS, THEME_COOKIE, parseTheme, themeAttribute, type ThemeChoice } from "@/lib/theme";
import "./globals.css";

// Self-hosted by next/font: the files are fetched at build time and served from the app's own origin,
// so visitors' browsers never contact Google.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", weight: ["500", "600", "700"], display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "NEPO", template: "%s · NEPO" },
  description: "Reach Yale clubs and companies through people you already know.",
  applicationName: "NEPO",
  appleWebApp: { capable: true, title: "NEPO", statusBarStyle: "default" },
};

/** The student's Light / Dark / Match device choice, from its cookie (see src/lib/theme.ts). */
async function themeChoice(): Promise<ThemeChoice> {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await themeChoice();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    // The browser bar matches the page: the chosen theme, or the device's when the choice is Match device.
    colorScheme: theme === "system" ? "light dark" : theme,
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
            { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
          ]
        : THEME_COLORS[theme],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = await themeChoice();
  return (
    <html
      lang="en"
      data-theme={themeAttribute(theme)}
      className={`h-full antialiased ${inter.variable} ${interTight.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-full bg-background text-foreground">{children}</body>
    </html>
  );
}
