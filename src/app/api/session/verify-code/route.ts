import { NextResponse } from "next/server";
import { redeemCode } from "@/lib/login-codes";
import { decideAccess, findUserByEmail, normaliseEmail, parsePortal } from "@/lib/portal-auth";
import { startSession } from "@/lib/session";
import { limited } from "../_limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const code = String(body.code ?? "").replace(/\D/g, "");
  const portal = parsePortal(body.portal);
  if (code.length !== 6) return NextResponse.json({ error: "Enter the 6-digit code from the email." }, { status: 400 });
  const tooMany = limited(req, "verify", 30);
  if (tooMany) return tooMany;

  const user = await findUserByEmail(email);
  const decision = decideAccess(user, portal, body.next);
  if (!decision.ok || !user) return NextResponse.json({ error: decision.ok ? "Sign-in failed." : decision.reason }, { status: 403 });

  const result = await redeemCode(email, "login", code);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });

  await startSession(user, decision.activeRole);
  return NextResponse.json({ ok: true, redirect: decision.redirect });
}
