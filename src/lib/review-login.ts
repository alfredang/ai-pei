/**
 * Sign-in for the app stores' reviewers, who cannot receive the email code.
 * One demo account (setting `app_review_login`: `{ email, codeHash }`) signs
 * in to the mobile API with a fixed 6-digit code. Only a keyed hash of the
 * code is stored, and the web sign-in pages never accept this code. The
 * account is a student, and may also be a teacher so that reviewers can see
 * the teacher view, but only of the reviewers' demo course: any other role, or
 * a teaching place in any other class, refuses the fixed code. Removing the
 * setting switches it off.
 */
import crypto from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, courses, settings } from "@/db/schema";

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

/** True when the roles are "student", or "student" and "teacher": the demo account can never be staff. */
export function reviewRolesOk(roles: readonly string[]): boolean {
  const set = new Set(roles);
  return set.size === roles.length && set.has("student") && roles.every((r) => r === "student" || r === "teacher");
}

/**
 * True when the demo account may sign in: its roles pass `reviewRolesOk` and,
 * when it is a teacher, every class it teaches belongs to the demo course.
 */
export async function reviewAccountOk(userId: number, roles: readonly string[]): Promise<boolean> {
  if (!reviewRolesOk(roles)) return false;
  if (!roles.includes("teacher")) return true;
  const [other] = await db
    .select({ id: classMembers.id })
    .from(classMembers)
    .innerJoin(classes, eq(classes.id, classMembers.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(and(eq(classMembers.userId, userId), eq(classMembers.role, "teacher"), ne(courses.slug, APP_REVIEW_COURSE_SLUG)))
    .limit(1);
  return !other;
}

export async function reviewCodeValid(email: string, code: string): Promise<boolean> {
  const login = await reviewLogin();
  if (!login || login.email !== email) return false;
  const expected = Buffer.from(login.codeHash);
  const got = Buffer.from(reviewCodeHash(email, code));
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}
