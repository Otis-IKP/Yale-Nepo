"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { THEME_CHOICES, themeAttribute, themeCookie, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Save the choice in this browser and switch the page at once, before the server re-renders it. */
function applyTheme(choice: ThemeChoice) {
  document.cookie = themeCookie(choice, window.location.protocol === "https:");
  const attr = themeAttribute(choice);
  if (attr) document.documentElement.setAttribute("data-theme", attr);
  else document.documentElement.removeAttribute("data-theme");
}

/**
 * Light / Dark / Match device. The choice is saved in a cookie in this browser (no request to the API), the
 * page switches at once, and a refresh lets the server render the same choice from then on.
 */
export function ThemeSwitch({ initial }: { initial: ThemeChoice }) {
  const router = useRouter();
  const [choice, setChoice] = useState<ThemeChoice>(initial);
  const [, startTransition] = useTransition();

  function pick(next: ThemeChoice) {
    setChoice(next);
    applyTheme(next);
    startTransition(() => router.refresh());
  }

  return (
    <fieldset>
      <legend className="sr-only">Appearance</legend>
      <div className="flex w-fit rounded-full bg-band p-1">
        {THEME_CHOICES.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex h-10 cursor-pointer items-center rounded-full px-4 text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              choice === option.value
                ? "bg-background text-foreground shadow-sm dark:ring-1 dark:ring-input"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name="theme"
              value={option.value}
              checked={choice === option.value}
              onChange={() => pick(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
