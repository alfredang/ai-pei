/**
 * Email one-time codes (OTP) for sign-in and registration.
 *
 * Codes are 6 digits, valid for 10 minutes, at most 5 wrong tries, single use.
 * Only a keyed hash is stored. A new code replaces any unused one for the same
 * email and purpose.
 */
import crypto from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { loginCodes } from "@/db/schema";
import { sendSystemEmail } from "@/lib/email";

export type CodePurpose = "login" | "register";
const TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(email: string, purpose: CodePurpose, code: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for sign-in codes");
  return crypto.createHmac("sha256", secret).update(`${purpose}:${email}:${code}`).digest("hex");
}

export async function issueCode(
  email: string,
  purpose: CodePurpose,
  payload: Record<string, unknown> | null = null,
): Promise<string> {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await db
    .update(loginCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(loginCodes.email, email), eq(loginCodes.purpose, purpose), isNull(loginCodes.usedAt)));
  await db.insert(loginCodes).values({
    email,
    purpose,
    payload,
    codeHash: hashCode(email, purpose, code),
    expiresAt: new Date(Date.now() + TTL_MS),
  });
  return code;
}

/** Returns the stored payload ({} when none) on success, or an error reason. */
export async function redeemCode(
  email: string,
  purpose: CodePurpose,
  code: string,
): Promise<{ ok: true; payload: Record<string, unknown> } | { ok: false; reason: string }> {
  const [row] = await db
    .select()
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), eq(loginCodes.purpose, purpose), isNull(loginCodes.usedAt)))
    .orderBy(desc(loginCodes.createdAt))
    .limit(1);
  if (!row) return { ok: false, reason: "No code is waiting for this email. Request a new one." };
  if (row.expiresAt.getTime() < Date.now()) {
    await db.update(loginCodes).set({ usedAt: new Date() }).where(eq(loginCodes.id, row.id));
    return { ok: false, reason: "That code has expired. Request a new one." };
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    return { ok: false, reason: "Too many wrong codes. Request a new one." };
  }
  const expected = Buffer.from(row.codeHash);
  const got = Buffer.from(hashCode(email, purpose, code.trim()));
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) {
    await db.update(loginCodes).set({ attempts: row.attempts + 1 }).where(eq(loginCodes.id, row.id));
    return { ok: false, reason: "That code is not correct. Check the latest email and try again." };
  }
  await db.update(loginCodes).set({ usedAt: new Date() }).where(eq(loginCodes.id, row.id));
  return { ok: true, payload: (row.payload as Record<string, unknown>) ?? {} };
}

/**
 * Email the code. In development without Gmail credentials the code is printed
 * to the server console instead, so sign-in can be tested locally.
 */
export async function deliverCode(email: string, code: string, purpose: CodePurpose): Promise<void> {
  const action = purpose === "register" ? "confirm your registration" : "sign in";
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:auto;color:#0B1F17">
      <h2 style="margin:0 0 12px">Your Tertiary Infotech Academy code</h2>
      <p>Use this code to ${action}. It expires in 10 minutes.</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#047857;margin:16px 0">${code}</p>
      <p style="color:#4F6358;font-size:13px">If you did not ask for this code, you can ignore this email.</p>
    </div>`;
  try {
    await sendSystemEmail({ to: email, subject: `${code} is your Tertiary Infotech Academy code`, html });
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[login-codes] email not sent (${(err as Error).message}); DEV code for ${email}: ${code}`);
      return;
    }
    console.error(`[login-codes] email not sent: ${(err as Error).message}`);
    throw err;
  }
}
