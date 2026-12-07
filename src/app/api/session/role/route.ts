import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { adminCookieOptions } from "@/lib/admin-session";
import { ACTIVE_ROLE_COOKIE, isRole, landingPath } from "@/lib/roles";

/** Role switcher ("View as"): only a role the user really holds. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!isRole(body.role) || !user.roles.includes(body.role)) {
    return NextResponse.json({ error: "You do not hold that role." }, { status: 403 });
  }
  const jar = await cookies();
  jar.set(ACTIVE_ROLE_COOKIE, body.role, adminCookieOptions());
  return NextResponse.json({ ok: true, redirect: landingPath(body.role) });
}
