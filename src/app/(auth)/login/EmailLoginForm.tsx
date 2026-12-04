"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";

type Step = "email" | "code" | "netid";

/**
 * Sign in with a Yale email: enter the address, type the 6-digit code that
 * arrives, and (first time only) give the NetID that goes with that address.
 */
export function EmailLoginForm({ next, startAt }: { next: string; startAt: Step }) {
  const [step, setStep] = useState<Step>(startAt);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [netid, setNetid] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function run(fn: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const sendCode = (again = false) =>
    run(async () => {
      await api("/api/auth/email/start", { body: { email } });
      setCode("");
      setResent(again);
      setStep("code");
    });

  const checkCode = () =>
    run(async () => {
      const res = await api<{ needs_netid: boolean; redirect?: string }>("/api/auth/email/verify", {
        body: { email, code, next },
      });
      if (res.needs_netid) setStep("netid");
      else window.location.href = res.redirect ?? "/";
    });

  const confirmNetid = () =>
    run(async () => {
      const res = await api<{ redirect: string }>("/api/auth/email/netid", { body: { netid, next } });
      window.location.href = res.redirect;
    });

  const alert = error ? (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : null;

  if (step === "email") {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void sendCode();
        }}
      >
        <Label htmlFor="login-email">Your Yale email</Label>
        <Input
          id="login-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="first.last@yale.edu"
          className="h-12 text-base"
        />
        {alert}
        <Button type="submit" size="tap" className="h-12 w-full text-base" disabled={pending || !email.trim()}>
          {pending ? "Sending…" : "Email me a sign-in code"}
        </Button>
        <p className="text-sm text-muted-foreground">Only @yale.edu addresses can sign in.</p>
      </form>
    );
  }

  if (step === "code") {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void checkCode();
        }}
      >
        <Label htmlFor="login-code">Enter the 6-digit code</Label>
        <p className="text-sm text-muted-foreground">
          {resent ? "We sent a new code to" : "We sent it to"} {email}. It works for 10 minutes.
        </p>
        <Input
          id="login-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          className="h-12 text-center text-xl tracking-[0.4em]"
        />
        {alert}
        <Button type="submit" size="tap" className="h-12 w-full text-base" disabled={pending || code.length !== 6}>
          {pending ? "Checking…" : "Continue"}
        </Button>
        <div className="flex justify-between text-sm">
          <button type="button" className="min-h-11 font-medium text-primary underline underline-offset-4" disabled={pending} onClick={() => setStep("email")}>
            Use a different email
          </button>
          <button type="button" className="min-h-11 font-medium text-primary underline underline-offset-4" disabled={pending} onClick={() => void sendCode(true)}>
            Send a new code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void confirmNetid();
      }}
    >
      <Label htmlFor="login-netid">One more step: your NetID</Label>
      <p className="text-sm text-muted-foreground">
        NEPO checks it against the Yale directory to confirm it&apos;s you. You only do this once.
      </p>
      <Input
        id="login-netid"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        autoFocus
        value={netid}
        onChange={(e) => setNetid(e.target.value)}
        placeholder="abc123"
        className="h-12 text-base"
      />
      {alert}
      <Button type="submit" size="tap" className="h-12 w-full text-base" disabled={pending || !netid.trim()}>
        {pending ? "Checking…" : "Confirm and sign in"}
      </Button>
    </form>
  );
}
