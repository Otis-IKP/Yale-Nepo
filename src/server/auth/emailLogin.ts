import { createHmac, randomInt } from "node:crypto";
import { and, eq, isNull, lt } from "drizzle-orm";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import type { Db } from "@/server/db/client";
import { emailLoginCodes, users, type User } from "@/server/db/schema";
import { requireEnv } from "@/server/env";
import { upsertFromDirectory } from "@/server/people/service";
import { yaliesLookup } from "@/server/yalies/client";
import { constantTimeEquals } from "./guards";
import { sendSignInCode } from "./emailSend";

/**
 * Sign-in without Yale CAS, in three steps:
 *
 * 1. `startEmailLogin`: a 6-digit code is emailed to an @yale.edu address.
 * 2. `verifyEmailCode`: the code proves the person reads that mailbox. Someone
 *    who has signed in before is recognised and is done.
 * 3. `confirmNetid`: a first-time user gives their NetID, and the Yale
 *    directory entry for that NetID must carry the same email. Otherwise they
 *    are not let in, so nobody can claim a classmate's NetID.
 *
 * NEPO does not store email addresses. Codes and users are keyed by a keyed
 * hash of the address, which is enough to recognise it and useless for mailing.
 */

const CODE_TTL_MS = 10 * 60 * 1000;
const PENDING_TTL_MS = 30 * 60 * 1000;

/** The email whose code was just accepted and which still owes a NetID, if that happened in the last 30 minutes. */
export function pendingEmail(session: { pendingEmail?: string; pendingEmailAt?: number }): string | null {
  if (!session.pendingEmail || !session.pendingEmailAt) return null;
  return Date.now() - session.pendingEmailAt <= PENDING_TTL_MS ? session.pendingEmail : null;
}
const MAX_ATTEMPTS = 5;

/** Exactly `name@yale.edu`: no other domains and no subdomains such as aya.yale.edu. */
export function normalizeYaleEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[a-z0-9._%+'-]{1,64}@yale\.edu$/.test(email)) {
    throw new AppError("invalid_email", "Use your @yale.edu email address.");
  }
  return email;
}

export function emailFingerprint(email: string): string {
  return createHmac("sha256", requireEnv("SESSION_SECRET")).update(`email:${email}`).digest("hex");
}

const codeHash = (emailHash: string, code: string) =>
  createHmac("sha256", requireEnv("SESSION_SECRET")).update(`code:${emailHash}:${code}`).digest("hex");

export async function startEmailLogin(db: Db, rawEmail: string, caller: string): Promise<void> {
  const email = normalizeYaleEmail(rawEmail);
  const emailHash = emailFingerprint(email);
  // Each send costs money and lands in someone's inbox, so it is capped per address, per caller and overall.
  await rateLimit(db, `email-login:start:${emailHash}`, 5, 15 * 60_000);
  await rateLimit(db, `email-login:caller:${caller}`, 20, 15 * 60_000);
  await rateLimit(db, "email-login:all", 600, 60 * 60_000);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.delete(emailLoginCodes).where(eq(emailLoginCodes.emailHash, emailHash));
  await db.delete(emailLoginCodes).where(lt(emailLoginCodes.expiresAt, new Date(Date.now() - 60 * 60_000)));
  await db.insert(emailLoginCodes).values({
    emailHash,
    codeHash: codeHash(emailHash, code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  await sendSignInCode(email, code);
}

/** Returns the email on success. A wrong code counts against the five tries the code allows. */
export async function verifyEmailCode(db: Db, rawEmail: string, rawCode: string): Promise<{ email: string; user: User | null }> {
  const email = normalizeYaleEmail(rawEmail);
  const emailHash = emailFingerprint(email);
  const wrong = new AppError("invalid_code", "That code isn't right or has expired. Check it, or ask for a new one.");
  const [row] = await db
    .select()
    .from(emailLoginCodes)
    .where(and(eq(emailLoginCodes.emailHash, emailHash), isNull(emailLoginCodes.usedAt)));
  if (!row || row.expiresAt.getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) throw wrong;
  if (!constantTimeEquals(codeHash(emailHash, rawCode.trim()), row.codeHash)) {
    await db.update(emailLoginCodes).set({ attempts: row.attempts + 1 }).where(eq(emailLoginCodes.id, row.id));
    throw wrong;
  }
  // Claimed atomically, so a code works once even if it is submitted twice at the same moment.
  const [claimed] = await db
    .update(emailLoginCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(emailLoginCodes.id, row.id), isNull(emailLoginCodes.usedAt)))
    .returning({ id: emailLoginCodes.id });
  if (!claimed) throw wrong;

  const [user] = await db.select().from(users).where(eq(users.emailHash, emailHash));
  if (user) {
    const [seen] = await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, user.id)).returning();
    return { email, user: seen };
  }
  return { email, user: null };
}

/**
 * First sign-in only. `email` comes from the session cookie set by
 * `verifyEmailCode`, never from the request.
 */
export async function confirmNetid(db: Db, email: string, rawNetid: string): Promise<User> {
  const netid = rawNetid.trim().toLowerCase();
  const emailHash = emailFingerprint(email);
  // Guessing NetIDs against the directory is capped per mailbox.
  await rateLimit(db, `email-login:netid:${emailHash}`, 8, 60 * 60_000);
  const noMatch = new AppError(
    "identity_not_confirmed",
    "We couldn't match that NetID to your email in the Yale directory. Check the NetID. If it's right, NEPO can't confirm you yet.",
  );

  const [taken] = await db.select().from(users).where(eq(users.netid, netid));
  if (taken?.emailHash && taken.emailHash !== emailHash) throw noMatch;

  const record = await yaliesLookup(netid);
  if (!record || record.email?.trim().toLowerCase() !== email) throw noMatch;

  await upsertFromDirectory(db, record);
  const [user] = await db
    .insert(users)
    .values({ netid, emailHash, lastSeenAt: new Date() })
    .onConflictDoUpdate({ target: users.netid, set: { emailHash, lastSeenAt: new Date() } })
    .returning();
  return user;
}
