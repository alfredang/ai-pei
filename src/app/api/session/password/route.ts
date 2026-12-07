import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { applyOwnerStartPassword, bootstrapOwner, decideAccess, findUserByEmail, normaliseEmail, parsePortal } from "@/lib/portal-auth";
import { startSession } from "@/lib/session";
import { limited } from "../_limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const password = String(body.password ?? "");
  const portal = parsePortal(body.portal);
  if (!email || !password || password.length > 200) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }
  const tooMany = limited(req, "password", 20);
  if (tooMany) return tooMany;

  if (portal === "admin") {
    await bootstrapOwner(email);
    await applyOwnerStartPassword(email);
  }
  const user = await findUserByEmail(email);
  const ok = user ? await bcrypt.compare(password, user.passwordHash).catch(() => false) : false;
  if (!user || !ok) {
    return NextResponse.json(
      { error: "Email or password is not correct. You can sign in with an email code instead." },
      { status: 401 },
    );
  }
  const decision = decideAccess(user, portal, body.next);
  if (!decision.ok) return NextResponse.json({ error: decision.reason }, { status: 403 });

  await startSession(user, decision.activeRole);
  return NextResponse.json({ ok: true, redirect: decision.redirect });
}
