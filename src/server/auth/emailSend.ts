import { AppError } from "@/lib/errors";
import { env } from "@/server/env";

/** Test and local hook: with MOCK_EXTERNAL=1 nothing is sent and the last message is kept here. */
export const outbox: { to: string; subject: string; text: string }[] = [];

/**
 * The only place NEPO sends an email, and the only email it sends: a sign-in
 * code to the person signing in. Goes through Resend's HTTP API.
 */
export async function sendSignInCode(to: string, code: string): Promise<void> {
  const subject = `${code} is your NEPO sign-in code`;
  const text = `Your NEPO sign-in code is ${code}.\n\nIt works for 10 minutes. If you didn't ask for it, ignore this email and nothing happens.`;
  const e = env();
  if (e.MOCK_EXTERNAL) {
    outbox.push({ to, subject, text });
    if (e.NODE_ENV !== "production" && e.NODE_ENV !== "test") console.info(`[sign-in] code for ${to}: ${code}`);
    return;
  }
  if (!e.RESEND_API_KEY) throw new AppError("upstream_error", "Sign-in email is not set up yet (RESEND_API_KEY is missing).");
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: e.EMAIL_FROM,
        to: [to],
        subject,
        text,
        html: `<p>Your NEPO sign-in code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It works for 10 minutes. If you didn't ask for it, ignore this email and nothing happens.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AppError("upstream_error", "We couldn't send the email. Try again in a moment.");
  }
  if (!res.ok) {
    // The provider's reply can name the address; log the status only.
    console.error(`[sign-in] email provider responded ${res.status}`);
    throw new AppError("upstream_error", "We couldn't send the email. Try again in a moment.");
  }
}
