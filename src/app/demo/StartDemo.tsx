"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

/** Starts a visit to the public demo and opens the app as that visit's made-up student. */
export function StartDemo() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setPending(true);
    setError(null);
    try {
      const res = await api<{ redirect: string }>("/api/auth/demo/start", { body: {} });
      window.location.href = res.redirect;
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button type="button" size="tap" onClick={start} disabled={pending} className="w-full sm:w-auto sm:px-10">
        {pending ? "Opening the demo…" : "Start the demo"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
