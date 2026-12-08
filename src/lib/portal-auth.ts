/**
 * The one access rule for every sign-in path (email code, password, Google,
 * registration): who may enter which portal, and where they land.
 *
 * - "learner" portal (/learnerlogin): students and teachers. Staff who sign in
 *   here are let through to their staff view, as on tertiarycourses.com.sg.
 * - "admin" portal (/adminlogin): developer, marketing and admin only.
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  canUsePortal,
  isStaff,
  landingPath,
  normaliseRoles,
  safeNext,
  canAccessAdminRoute,
  type Role,
} from "@/lib/roles";

export type Portal = "learner" | "admin";

export function parsePortal(v: unknown): Portal {
  return v === "admin" ? "admin" : "learner";
}

export function normaliseEmail(v: unknown): string {
  return String(v ?? "").trim().toLowerCase();
}

/**
 * Owner bootstrap: the site owner's staff email, as a SHA-256 fingerprint so
 * the address is not published in this public repo. The first staff sign-in
 * request for it creates an Admin account (once: guarded by a settings flag,
 * so removing the account later does not bring it back). It still needs the
 * emailed code, so only that mailbox can complete the sign-in.
 */
const OWNER_EMAIL_SHA256 = "0f396ec5c473517abfc02b784349cc4755b70d42f3e865bd5278d0ba7ff68566";

export async function bootstrapOwner(email: string): Promise<void> {
  if (crypto.createHash("sha256").update(email).digest("hex") !== OWNER_EMAIL_SHA256) return;
  const done = await db.execute(sql`SELECT 1 FROM settings WHERE key = 'lms:owner_bootstrapped'`);
  if (done.rows.length > 0) return;
  const existing = await findUserByEmail(email);
  if (existing) {
    // Already there (perhaps with other capitals or roles): make sure it is an active Admin.
    const roles = Array.from(new Set([...normaliseRoles(existing.roles), "admin" as const]));
    await db.update(users).set({ roles, role: "admin", active: true }).where(eq(users.id, existing.id));
  } else {
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
    await db.insert(users).values({ email, name: "Site owner", passwordHash, roles: ["admin"], role: "admin" });
  }
  await db.execute(sql`
    INSERT INTO settings (key, value, updated_at) VALUES ('lms:owner_bootstrapped', 'true'::jsonb, now())
    ON CONFLICT (key) DO NOTHING
  `);
}

/**
 * Recovery for the owner when the site cannot send email (no Gmail
 * credentials yet): a one-time starting password, stored here only as a
 * bcrypt hash of a long random value. Applied once, on the first staff
 * password sign-in for the owner's address; change it afterwards in Users.
 */
const OWNER_START_PASSWORD_BCRYPT = "$2a$12$IFyDCk1LLyIjDhUFtkU3zODnqN2s6/pohKEvcyrsvBLt.jxm8u7qe";

export async function applyOwnerStartPassword(email: string): Promise<void> {
  if (crypto.createHash("sha256").update(email).digest("hex") !== OWNER_EMAIL_SHA256) return;
  const done = await db.execute(sql`SELECT 1 FROM settings WHERE key = 'lms:owner_start_password'`);
  if (done.rows.length > 0) return;
  const user = await findUserByEmail(email);
  if (!user) return;
  await db.update(users).set({ passwordHash: OWNER_START_PASSWORD_BCRYPT }).where(eq(users.id, user.id));
  await db.execute(sql`
    INSERT INTO settings (key, value, updated_at) VALUES ('lms:owner_start_password', 'true'::jsonb, now())
    ON CONFLICT (key) DO NOTHING
  `);
}

export async function findUserByEmail(email: string) {
  // Case-insensitive: older rows may keep the capitals they were typed with.
  const [row] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.toLowerCase()}`).limit(1);
  return row ?? null;
}

type Decision =
  | { ok: true; activeRole: Role; redirect: string }
  | { ok: false; reason: string };

export function decideAccess(
  user: { active: boolean; roles: unknown } | null,
  portal: Portal,
  next?: string | null,
): Decision {
  if (!user) {
    return {
      ok: false,
      reason:
        portal === "admin"
          ? "No staff account uses this email. Check the spelling or ask an admin to add you."
          : "No account uses this email. Check the spelling, or register with your Course Run ID.",
    };
  }
  if (!user.active) {
    return { ok: false, reason: "This account is switched off. Please contact the academy." };
  }
  const roles = normaliseRoles(user.roles);

  if (portal === "admin") {
    if (!isStaff(roles)) {
      return {
        ok: false,
        reason: "This account has no staff access. Students and teachers sign in at the LMS login.",
      };
    }
    const activeRole: Role = roles.includes("admin")
      ? "admin"
      : roles.includes("principal")
        ? "principal"
        : roles.includes("developer")
          ? "developer"
          : "marketing";
    const wanted = safeNext(next, "");
    const redirect =
      wanted.startsWith("/admin") && canAccessAdminRoute(roles, wanted) ? wanted : landingPath(activeRole);
    return { ok: true, activeRole, redirect };
  }

  if (canUsePortal(roles) && (roles.includes("teacher") || roles.includes("student"))) {
    const activeRole: Role = roles.includes("teacher") ? "teacher" : "student";
    const wanted = safeNext(next, "");
    return { ok: true, activeRole, redirect: wanted.startsWith("/lms") ? wanted : landingPath(activeRole) };
  }
  if (isStaff(roles)) {
    const activeRole: Role = roles.includes("admin")
      ? "admin"
      : roles.includes("principal")
        ? "principal"
        : roles.includes("developer")
          ? "developer"
          : "marketing";
    return { ok: true, activeRole, redirect: landingPath(activeRole) };
  }
  return {
    ok: false,
    reason: "Your account is waiting for approval by the academy. We will email you once it is ready.",
  };
}
