/**
 * Sign-in for the app stores' reviewers, who cannot receive the email code.
 * One demo student account (setting `app_review_login`: `{ email, codeHash }`)
 * signs in to the mobile API with a fixed 6-digit code. Only a keyed hash of
 * the code is stored, the account must hold the student role and nothing else,
 * and the web sign-in pages never accept this code. Removing the setting
 * switches it off.
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

const KEY = "app_review_login";

/**
 * The reviewers' demo course (draft) and its class C900001, kept on production
 * for the App Store and Google Play reviews. It is left out of the admin
 * course catalogue; delete it only once the apps no longer need a review login.
 */
export const APP_REVIEW_COURSE_SLUG = "demo-course-app-review";

export function reviewCodeHash(email: string, code: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for the review sign-in");
  return crypto.createHmac("sha256", secret).update(`review:${email}:${code}`).digest("hex");
}

async function reviewLogin(): Promise<{ email: string; codeHash: string } | null> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  const v = row?.value as { email?: unknown; codeHash?: unknown } | null | undefined;
  if (!v || typeof v.email !== "string" || typeof v.codeHash !== "string" || !v.email || !v.codeHash) return null;
  return { email: v.email.trim().toLowerCase(), codeHash: v.codeHash };
}

/** True when this (normalised) email is the reviewers' demo account. */
export async function isReviewEmail(email: string): Promise<boolean> {
  return (await reviewLogin())?.email === email;
}

/** True when the roles are exactly "student": the demo account can never be staff or a teacher. */
export function reviewRolesOk(roles: readonly string[]): boolean {
  return roles.length === 1 && roles[0] === "student";
}

export async function reviewCodeValid(email: string, code: string): Promise<boolean> {
  const login = await reviewLogin();
  if (!login || login.email !== email) return false;
  const expected = Buffer.from(login.codeHash);
  const got = Buffer.from(reviewCodeHash(email, code));
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}
