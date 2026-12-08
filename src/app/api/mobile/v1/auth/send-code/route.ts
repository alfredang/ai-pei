import { NextResponse } from "next/server";
import { limited } from "@/app/api/session/_limit";
import { deliverCode, issueCode } from "@/lib/login-codes";
import { decideAccess, findUserByEmail, normaliseEmail } from "@/lib/portal-auth";
import { isReviewEmail } from "@/lib/review-login";

/** Step 1 of the app's sign-in: email a 6-digit code (same rules as /learnerlogin). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const tooMany = limited(req, "send", 20) ?? limited(req, "send-email", 5, email);
  if (tooMany) return tooMany;

  const decision = decideAccess(await findUserByEmail(email), "learner");
  if (!decision.ok) return NextResponse.json({ error: decision.reason }, { status: 403 });

  // The app stores' demo account signs in with its fixed code: nothing is emailed.
  if (await isReviewEmail(email)) return NextResponse.json({ ok: true });

  const code = await issueCode(email, "login");
  try {
    await deliverCode(email, code, "login");
  } catch {
    return NextResponse.json({ error: "We could not send the email just now. Please try again shortly." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
