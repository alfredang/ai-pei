/**
 * Sign-in for the TIA LMS mobile apps (/api/mobile/v1). The app signs in with
 * the same 6-digit email code as /learnerlogin and gets a bearer token:
 * `m1.<userId>.<expiresAtSec>.<sig>`, HMAC-signed with AUTH_SECRET, 180 days.
 * The user row is re-read on every request, so switching an account off or
 * removing its roles ends the app's access at once.
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { canUsePortal, normaliseRoles, resolveActiveRole } from "@/lib/roles";
import type { CurrentUser } from "@/lib/session";

const TTL_SEC = 60 * 60 * 24 * 180;

function sign(payload: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to sign mobile tokens");
  return crypto.createHmac("sha256", secret).update(`mobile:${payload}`).digest("base64url");
}

export function mintMobileToken(userId: number): string {
  const payload = `m1.${userId}.${Math.floor(Date.now() / 1000) + TTL_SEC}`;
  return `${payload}.${sign(payload)}`;
}

function verifyMobileToken(raw: string): number | null {
  const parts = raw.split(".");
  if (parts.length !== 4 || parts[0] !== "m1") return null;
  const payload = parts.slice(0, 3).join(".");
  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null;
  }
  if (parts[3].length !== expected.length || !crypto.timingSafeEqual(Buffer.from(parts[3]), Buffer.from(expected))) return null;
  const userId = Number(parts[1]);
  const expiresAt = Number(parts[2]);
  if (!Number.isInteger(userId) || !Number.isFinite(expiresAt) || expiresAt < Date.now() / 1000) return null;
  return userId;
}

/**
 * The app's user from `Authorization: Bearer <token>`, or null. The view
 * (student or teacher) comes from the `X-TIA-Role` header when the user holds
 * that role.
 */
export async function mobileUser(req: Request): Promise<CurrentUser | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  const userId = m ? verifyMobileToken(m[1]) : null;
  if (!userId) return null;
  const [row] = await db
    .select({ id: users.id, email: users.email, name: users.name, phone: users.phone, roles: users.roles, active: users.active, photoUrl: users.photoUrl })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row || !row.active) return null;
  const roles = normaliseRoles(row.roles);
  if (!canUsePortal(roles)) return null;
  const wanted = req.headers.get("x-tia-role");
  const fallback = roles.includes("teacher") ? "teacher" : roles.includes("student") ? "student" : null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    roles,
    activeRole: resolveActiveRole(roles, wanted ?? fallback),
    photoUrl: row.photoUrl,
  };
}

export function unauthorised() {
  return NextResponse.json({ error: "Sign in again." }, { status: 401 });
}

export function publicUser(u: CurrentUser) {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, photoUrl: u.photoUrl, roles: u.roles, activeRole: u.activeRole };
}

const CERT_LINK_TTL_SEC = 60 * 30;

/**
 * A 30-minute link the app opens to show one certificate without a web
 * sign-in: `/certificate-view/<id>/<expiresAtSec>.<sig>`. The dot keeps the
 * path out of the public pages' ".html" redirect.
 */
export function certificateViewPath(certId: number): string {
  const exp = Math.floor(Date.now() / 1000) + CERT_LINK_TTL_SEC;
  return `/certificate-view/${certId}/${exp}.${sign(`cert-view.${certId}.${exp}`)}`;
}

export function certificateViewValid(certId: number, token: string): boolean {
  const [exp, sig, ...rest] = token.split(".");
  if (!exp || !sig || rest.length || !Number.isInteger(certId)) return false;
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now() / 1000) return false;
  let expected: string;
  try {
    expected = sign(`cert-view.${certId}.${exp}`);
  } catch {
    return false;
  }
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
