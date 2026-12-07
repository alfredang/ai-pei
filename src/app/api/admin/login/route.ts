/**
 * Legacy password sign-in endpoint for the staff portal. New pages use
 * /api/session/password; this stays so old bookmarks/scripts keep working,
 * and applies the same staff-only rule.
 */
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { decideAccess, findUserByEmail, normaliseEmail } from "@/lib/portal-auth";
import { startSession } from "@/lib/session";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const password = String(body.password ?? "");
  if (!checkRateLimit(`admin-login:${clientIp(req)}`, { limit: 20, windowMs: 600_000 }).ok) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }
  const user = await findUserByEmail(email);
  const ok = user && password ? await bcrypt.compare(password, user.passwordHash).catch(() => false) : false;
  if (!user || !ok) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  const decision = decideAccess(user, "admin");
  if (!decision.ok) return NextResponse.json({ error: decision.reason }, { status: 403 });
  await startSession(user, decision.activeRole);
  return NextResponse.json({ ok: true, redirect: decision.redirect });
}
