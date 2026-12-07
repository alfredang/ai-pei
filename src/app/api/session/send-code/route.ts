import { NextResponse } from "next/server";
import { issueCode, deliverCode } from "@/lib/login-codes";
import { bootstrapOwner, decideAccess, findUserByEmail, normaliseEmail, parsePortal } from "@/lib/portal-auth";
import { limited } from "../_limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const portal = parsePortal(body.portal);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const tooMany = limited(req, "send", 20) ?? limited(req, "send-email", 5, email);
  if (tooMany) return tooMany;

  if (portal === "admin") await bootstrapOwner(email);
  const decision = decideAccess(await findUserByEmail(email), portal);
  if (!decision.ok) return NextResponse.json({ error: decision.reason }, { status: 403 });

  const code = await issueCode(email, "login");
  try {
    await deliverCode(email, code, "login");
  } catch {
    return NextResponse.json(
      { error: "We could not send the email just now. Please use your password, or try again shortly." },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true });
}
