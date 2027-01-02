"use server";

/**
 * The public, no-sign-in class check-in (as on ai-mms). Anyone with the class's
 * signed link can post here, so it is rate-limited, it accepts only during a
 * session, and it never answers with anything stored about the email typed.
 */
import { cookies, headers } from "next/headers";
import { asc, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { attendance, attendanceSignatures, classSessions, classes } from "@/db/schema";
import { checkinSigValid, openSession, validateSignature } from "@/lib/attendance";
import { findUserByEmail } from "@/lib/portal-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { sessionLabels } from "@/lib/session-labels";
import { EMAIL_PATTERN, findOrCreatePerson, insertWalkin, membershipsOf } from "@/lib/walkins";

export type CheckInState =
  | null
  | { ok: false; error: string }
  | {
      ok: true;
      role: "student" | "teacher";
      message: string;
      name: string;
      email: string;
      phone: string;
      runCode: string;
      session: string;
      time: string;
      meetingUrl: string | null;
      whatsapp: { url: string; svg: string } | null;
    };

const fail = (error: string): CheckInState => ({ ok: false, error });
const CLOSED = "Check-in is not open for this class right now.";
const FAILED = "Check-in failed. Please try again.";

export async function submitCheckIn(_prev: CheckInState, formData: FormData): Promise<CheckInState> {
  const classId = Number(formData.get("classId"));
  if (!Number.isInteger(classId) || !checkinSigValid(classId, String(formData.get("sig") ?? ""))) {
    return fail("This check-in link is not valid.");
  }
  if (String(formData.get("website") ?? "").trim()) return fail(FAILED); // honeypot

  const head = await headers();
  const ip = clientIp(new Request("http://checkin.local", { headers: head }));
  const tenMinutes = 10 * 60 * 1000;
  const tooMany = (key: string, limit: number) => !checkRateLimit(key, { limit, windowMs: tenMinutes }).ok;
  // A whole class can share one address; the class-wide limit holds when addresses are faked.
  if (tooMany(`checkin:ip:${classId}:${ip}`, 80) || tooMany(`checkin:class:${classId}`, 300)) {
    return fail("Too many attempts. Please wait a few minutes and try again.");
  }

  const role = formData.get("role") === "teacher" ? "teacher" : "student";
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = role === "student" ? String(formData.get("phone") ?? "").trim() : "";
  if (name.length < 2 || name.length > 200 || email.length > 255 || !EMAIL_PATTERN.test(email)) {
    return fail("Please enter your full name and a valid email address.");
  }
  if (phone && !/^[0-9+()\-\s]{6,40}$/.test(phone)) return fail("Please enter a valid phone number, or leave it blank.");
  if (tooMany(`checkin:email:${classId}:${email}`, 10)) return fail("Too many attempts. Please wait a few minutes and try again.");
  const image = validateSignature(formData.get("signature"));
  if (!image) return fail("Please sign in the signature box with your finger, then tap Check In.");

  const [cls] = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  const session = cls && cls.status !== "cancelled" ? await openSession(classId) : null;
  if (!cls || !session) return fail(CLOSED);

  let user = await findUserByEmail(email);
  const mine = user ? await membershipsOf(classId, user.id) : [];
  const teaches = mine.some((m) => m.role === "teacher" && m.status === "enrolled");
  const place = mine.find((m) => m.role === "student");

  if (role === "teacher") {
    if (!user || !teaches) return fail("This email is not the teacher of this class. Please use the email of your teacher account, or choose Student.");
  } else {
    if (teaches) return fail("You are the teacher of this class, so you are not checked in as a student. Choose Teacher.");
    if (place?.status === "withdrawn" || user?.active === false) return fail("We cannot check you in with this email. Please speak to your teacher.");
    if (!place) {
      // Not on the class list: recorded as a walk-in.
      if (!user && tooMany(`checkin:walkin:${classId}`, 40)) return fail("Too many attempts. Please ask your teacher to add you.");
      user = await findOrCreatePerson(email, name, phone || null);
      await insertWalkin(classId, user.id);
    }
  }
  if (!user) return fail(FAILED);
  const walkin = role === "student" && (!place || place.status === "walkin");

  // The name typed is kept with the signature; the account's own name stays as it is.
  await db
    .insert(attendanceSignatures)
    .values({ sessionId: session.id, userId: user.id, signerRole: role, image, signerName: name, capturedById: null, signedAt: new Date() })
    .onConflictDoUpdate({
      target: [attendanceSignatures.sessionId, attendanceSignatures.userId, attendanceSignatures.signerRole],
      set: { image, signedAt: new Date(), signerName: name, capturedById: null },
    });

  let already = false;
  if (role === "student") {
    const before = await db.select().from(attendance).where(eq(attendance.sessionId, session.id));
    const old = before.find((m) => m.userId === user.id)?.status;
    already = old === "present" || old === "late";
    if (!already) {
      await db
        .insert(attendance)
        .values({ sessionId: session.id, userId: user.id, status: "present", method: "qr", markedAt: new Date() })
        .onConflictDoUpdate({
          target: [attendance.sessionId, attendance.userId],
          set: { status: "present", method: "qr", reason: null, markedById: null, markedAt: new Date() },
        });
    }
  }

  const all = await db
    .select()
    .from(classSessions)
    .where(eq(classSessions.classId, classId))
    .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  // The class WhatsApp group is offered after the first session only.
  const whatsapp =
    role === "student" && cls.whatsappUrl && all[0]?.id === session.id
      ? { url: cls.whatsappUrl, svg: await QRCode.toString(cls.whatsappUrl, { type: "svg", margin: 1, color: { dark: "#0b1f17", light: "#ffffff" } }) }
      : null;

  (await cookies()).set("tia_checkin", Buffer.from(JSON.stringify({ name, email, phone, role })).toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    secure: head.get("x-forwarded-proto")?.startsWith("https") ?? false,
    path: "/lms/checkin",
    maxAge: 30 * 24 * 60 * 60,
  });

  return {
    ok: true,
    role,
    message:
      role === "teacher"
        ? "You are checked in as the teacher. Your signature is saved for this session."
        : already
          ? "You were already checked in for this session. Your signature is saved."
          : "You are checked in and your signature is saved. Thank you!",
    name,
    email,
    phone,
    runCode: cls.runCode,
    session: sessionLabels(all).get(session.id)!.label,
    time: new Date().toLocaleString("en-SG", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" }),
    // A walk-in is not given the class's live link: they are not enrolled.
    meetingUrl: walkin ? null : cls.meetingUrl,
    whatsapp,
  };
}
