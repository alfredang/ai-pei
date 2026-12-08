/**
 * Post-Google landing — runs after NextAuth has set its JWT cookie via the
 * Google callback. Applies the shared portal access rule, then mints the
 * site's own HMAC session cookie so every sign-in path ends the same way.
 */
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { decideAccess, findUserByEmail, parsePortal } from "@/lib/portal-auth";
import { startSession, endSession } from "@/lib/session";

export async function GET(req: Request) {
  const session = await auth();
  const url = new URL(req.url);
  const portal = parsePortal(url.searchParams.get("portal") ?? "admin");
  const loginPath = portal === "admin" ? "/adminlogin" : "/studentlogin";

  // `req.url` reflects the internal container hostname behind Coolify/Traefik.
  // Always anchor redirects to the public site URL.
  const publicBase = process.env.AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || url.origin;

  if (!session?.user?.email) {
    return NextResponse.redirect(new URL(`${loginPath}?error=oauth`, publicBase));
  }
  const user = await findUserByEmail(session.user.email.toLowerCase());
  const decision = decideAccess(user, portal, url.searchParams.get("from"));
  if (!decision.ok || !user) {
    await endSession();
    return NextResponse.redirect(new URL(`${loginPath}?error=not-authorized`, publicBase));
  }
  await startSession(user, decision.activeRole);
  return NextResponse.redirect(new URL(decision.redirect, publicBase));
}
