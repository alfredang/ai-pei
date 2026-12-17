import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { affiliates, affiliateReferrals } from "@/db/schema";
import { ensureAffiliateTables } from "@/lib/ensure-affiliate-tables";
import { sendApplicationEmail } from "@/lib/email";
import { escalate } from "@/lib/escalations";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { checkBlocklist } from "@/lib/lead-blocklist";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * International-student application from /apply.html. `ref` is the affiliate
 * code from the tracking link; unknown or inactive codes are still saved (raw
 * code kept) but not attributed to an affiliate.
 */
const schema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(5).max(50),
  nationality: z.string().trim().min(1).max(100),
  program: z.string().trim().min(1).max(500),
  preferredStart: z.string().trim().min(1).max(50),
  mode: z.enum(["Online", "Physical"]),
  message: z.string().max(5000).optional().nullable(),
  acknowledged: z.literal(true),
  ref: z.string().trim().max(64).optional().nullable(),
  // Contract details, sent by the programme registration form only.
  idType: z.enum(["passport", "nric", "fin"]).optional().nullable(),
  idNumber: z.string().trim().min(5).max(32).regex(/^[A-Za-z0-9-]+$/).optional().nullable(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => {
      const age = ageOn(v, new Date());
      return age >= 15 && age <= 100;
    })
    .optional()
    .nullable(),
  highestQualification: z.string().trim().min(1).max(100).optional().nullable(),
  qualificationDetails: z.string().trim().min(1).max(500).optional().nullable(),
  workExperienceYears: z.number().int().min(0).max(60).optional().nullable(),
  turnstileToken: z.string().max(2048).optional().nullable(),
});

/** Age in whole years on a date, from "YYYY-MM-DD". */
function ageOn(dob: string, on: Date): number {
  const [y, m, d] = dob.split("-").map(Number);
  let age = on.getUTCFullYear() - y;
  if (on.getUTCMonth() + 1 < m || (on.getUTCMonth() + 1 === m && on.getUTCDate() < d)) age -= 1;
  return age;
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const limited = checkRateLimit(`apply:${ip}`, { limit: 5, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  const captcha = await verifyTurnstileToken(data.turnstileToken, ip);
  if (!captcha.ok) {
    return NextResponse.json(
      { error: "Captcha verification failed", reason: captcha.reason },
      { status: 400 },
    );
  }

  const verdict = await checkBlocklist(data.email).catch(() => "neutral" as const);
  if (verdict === "block") return NextResponse.json({ ok: true });

  await ensureAffiliateTables();

  const code = data.ref?.toLowerCase() || null;
  const [affiliate] = code
    ? await db
        .select({ id: affiliates.id, name: affiliates.name, code: affiliates.code })
        .from(affiliates)
        .where(and(eq(affiliates.code, code), eq(affiliates.active, true)))
        .limit(1)
    : [];

  const [saved] = await db.insert(affiliateReferrals).values({
    affiliateId: affiliate?.id ?? null,
    affiliateCode: code,
    name: data.name,
    email: data.email,
    phone: data.phone,
    nationality: data.nationality,
    program: data.program,
    preferredStart: data.preferredStart,
    mode: data.mode,
    message: data.message || null,
    idType: data.idNumber ? (data.idType ?? "passport") : null,
    idNumber: data.idNumber?.toUpperCase() ?? null,
    dateOfBirth: data.dateOfBirth ?? null,
    highestQualification: data.highestQualification ?? null,
    qualificationDetails: data.qualificationDetails ?? null,
    workExperienceYears: data.workExperienceYears ?? null,
  }).returning({ id: affiliateReferrals.id });

  try {
    await sendApplicationEmail({
      ...data,
      affiliate: affiliate
        ? `${affiliate.name} (${affiliate.code})`
        : code
          ? `Unknown code "${code}"`
          : "Direct (no affiliate)",
    });
  } catch (err) {
    console.error("[apply] email send failed", err);
    await escalate(
      "application_email_failed",
      `application:${saved?.id ?? data.email}`,
      `${data.name} applied for ${data.program}: ${err instanceof Error ? err.message : String(err)}`,
      "/admin/affiliates/referrals",
    );
    // Application is still saved in DB; don't fail the request
  }

  return NextResponse.json({ ok: true });
}
