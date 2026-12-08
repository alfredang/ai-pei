/**
 * Who is signed in, for every area of the site (/lms portal and /admin).
 *
 * One session cookie serves every role: the HMAC-signed `ti_admin_session`
 * (name kept so existing staff sessions survive), with NextAuth's JWT cookie
 * (Google sign-in) as a fallback. The user row is re-read on every request, so
 * a role change or deactivation takes effect immediately.
 */
import { cookies } from "next/headers";
import { getToken } from "next-auth/jwt";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  ADMIN_COOKIE_NAME,
  adminCookieOptions,
  mintAdminSessionValue,
  verifyAdminSessionValue,
} from "@/lib/admin-session";
import { ACTIVE_ROLE_COOKIE, normaliseRoles, resolveActiveRole, type Role } from "@/lib/roles";

export type CurrentUser = {
  id: number;
  email: string;
  name: string;
  phone: string | null;
  roles: Role[];
  activeRole: Role | null;
  photoUrl: string | null;
};

const userCols = {
  id: users.id,
  email: users.email,
  name: users.name,
  phone: users.phone,
  roles: users.roles,
  active: users.active,
  photoUrl: users.photoUrl,
};

async function loadUser(by: { id?: number; email?: string }) {
  const where = by.id !== undefined ? eq(users.id, by.id) : eq(users.email, by.email ?? "");
  const [row] = await db.select(userCols).from(users).where(where).limit(1);
  return row ?? null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = await cookies();
  let row: Awaited<ReturnType<typeof loadUser>> | null = null;

  const custom = verifyAdminSessionValue(jar.get(ADMIN_COOKIE_NAME)?.value);
  if (custom) {
    const u = await loadUser({ id: custom.userId });
    if (u && u.email === custom.email) row = u;
  }

  if (!row && process.env.AUTH_SECRET) {
    try {
      const cookieHeader = jar
        .getAll()
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      const token = await getToken({
        req: { headers: { cookie: cookieHeader } } as unknown as Request,
        secret: process.env.AUTH_SECRET,
        cookieName:
          process.env.NODE_ENV === "production"
            ? "__Secure-authjs.session-token"
            : "authjs.session-token",
      });
      const email = typeof token?.email === "string" ? token.email : "";
      if (email) {
        const u = await loadUser({ email: email.toLowerCase() });
        if (u) row = u;
      }
    } catch {
      // no valid NextAuth session
    }
  }

  if (!row || !row.active) return null;
  const roles = normaliseRoles(row.roles);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    roles,
    activeRole: resolveActiveRole(roles, jar.get(ACTIVE_ROLE_COOKIE)?.value),
    photoUrl: row.photoUrl,
  };
}

/** Start a session for a user (all sign-in paths end here). Route handlers only. */
export async function startSession(user: { id: number; email: string }, activeRole?: Role | null) {
  const jar = await cookies();
  jar.set(ADMIN_COOKIE_NAME, mintAdminSessionValue(user.id, user.email), adminCookieOptions());
  if (activeRole) jar.set(ACTIVE_ROLE_COOKIE, activeRole, adminCookieOptions());
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE_NAME);
  jar.delete(ACTIVE_ROLE_COOKIE);
  jar.delete("authjs.session-token");
  jar.delete("__Secure-authjs.session-token");
}
