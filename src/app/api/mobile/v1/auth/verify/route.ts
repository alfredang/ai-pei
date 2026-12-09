import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { limited } from "@/app/api/session/_limit";
import { db } from "@/db";
import { users } from "@/db/schema";
import { redeemCode } from "@/lib/login-codes";
import { mintMobileToken } from "@/lib/mobile-auth";
import { decideAccess, findUserByEmail, normaliseEmail } from "@/lib/portal-auth";
import { isReviewEmail, reviewAccountOk, reviewCodeValid } from "@/lib/review-login";
import { normaliseRoles } from "@/lib/roles";

/** Step 2 of the app's sign-in: exchange the emailed code for a bearer token. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (code.length !== 6) return NextResponse.json({ error: "Enter the 6-digit code from the email." }, { status: 400 });
  const tooMany = limited(req, "verify", 30);
  if (tooMany) return tooMany;

  const user = await findUserByEmail(email);
  const decision = decideAccess(user, "learner");
  if (!decision.ok || !user) return NextResponse.json({ error: decision.ok ? "Sign-in failed." : decision.reason }, { status: 403 });

  if (await isReviewEmail(email)) {
    // The app stores' demo account: a fixed code, a student (and a teacher of the demo course only), and a tight limit per email.
    const slow = limited(req, "verify-review", 10, email);
    if (slow) return slow;
    if (!(await reviewAccountOk(user.id, normaliseRoles(user.roles))) || !(await reviewCodeValid(email, code))) {
      return NextResponse.json({ error: "That code is not correct. Check the latest email and try again." }, { status: 400 });
    }
  } else {
    const result = await redeemCode(email, "login", code);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
  }

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  return NextResponse.json({
    token: mintMobileToken(user.id),
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone, photoUrl: user.photoUrl, roles: normaliseRoles(user.roles), activeRole: decision.activeRole },
  });
}
