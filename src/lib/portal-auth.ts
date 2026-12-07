/**
 * The one access rule for every sign-in path (email code, password, Google,
 * registration): who may enter which portal, and where they land.
 *
 * - "learner" portal (/learnerlogin): students and teachers. Staff who sign in
 *   here are let through to their staff view, as on tertiarycourses.com.sg.
 * - "admin" portal (/adminlogin): developer, marketing and admin only.
 */
import { eq } from "drizzle-orm";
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

export async function findUserByEmail(email: string) {
  const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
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
    const activeRole: Role = roles.includes("admin") ? "admin" : roles.includes("developer") ? "developer" : "marketing";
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
    const activeRole: Role = roles.includes("admin") ? "admin" : roles.includes("developer") ? "developer" : "marketing";
    return { ok: true, activeRole, redirect: landingPath(activeRole) };
  }
  return {
    ok: false,
    reason: "Your account is waiting for approval by the academy. We will email you once it is ready.",
  };
}
