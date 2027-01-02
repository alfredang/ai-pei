/**
 * Walk-ins (as on ai-mms): people on a class's attendance record who are not
 * enrolled. A walk-in is a class_members row with status "walkin", which gives
 * no access to anything; a new account made for one has no role, so it cannot
 * sign in either. Enrolling or registering them later turns the row into a place.
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { attendance, attendanceSignatures, classMembers, classSessions, users } from "@/db/schema";
import { WALKIN } from "@/lib/lms";
import { findUserByEmail } from "@/lib/portal-auth";
import { legacyRoleFor } from "@/lib/roles";

export const EMAIL_PATTERN = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

/** The account with this email, or a new one with no role. An existing account's own name and details stand. */
export async function findOrCreatePerson(email: string, name: string, phone: string | null) {
  const existing = await findUserByEmail(email);
  if (existing) return existing;
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
  await db.insert(users).values({ email, name, phone, passwordHash, roles: [], role: legacyRoleFor([]) }).onConflictDoNothing();
  return (await findUserByEmail(email))!;
}

/** This person's places in the class (as student, as teacher). */
export async function membershipsOf(classId: number, userId: number) {
  return db
    .select({ role: classMembers.role, status: classMembers.status })
    .from(classMembers)
    .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, userId)));
}

export async function insertWalkin(classId: number, userId: number) {
  await db.insert(classMembers).values({ classId, userId, role: "student", status: WALKIN }).onConflictDoNothing();
}

/**
 * Take a walk-in off this class with their marks and signatures here. Only a row
 * that is still a walk-in is touched, and the account itself is never deleted.
 */
export async function removeWalkin(classId: number, userId: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const gone = await tx
      .delete(classMembers)
      .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, userId), eq(classMembers.role, "student"), eq(classMembers.status, WALKIN)))
      .returning({ id: classMembers.id });
    if (!gone.length) return false;
    const ids = (await tx.select({ id: classSessions.id }).from(classSessions).where(eq(classSessions.classId, classId))).map((s) => s.id);
    if (ids.length) {
      await tx.delete(attendance).where(and(eq(attendance.userId, userId), inArray(attendance.sessionId, ids)));
      await tx
        .delete(attendanceSignatures)
        .where(and(eq(attendanceSignatures.userId, userId), eq(attendanceSignatures.signerRole, "student"), inArray(attendanceSignatures.sessionId, ids)));
    }
    return true;
  });
}
