/**
 * Data for the signed attendance sheet (PEI format: one row per student, one
 * column per class day, the signature in each cell, the trainer's signature
 * underneath) and its CSV export.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { attendance, attendanceSignatures, classSessions, users } from "@/db/schema";
import { classRoster } from "@/lib/lms";

export async function attendanceSheetData(classId: number) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const students = (await classRoster(classId)).filter((r) => r.role === "student" && r.status !== "withdrawn");
  const ids = sessions.map((s) => s.id);
  const [marks, sigs] = ids.length
    ? await Promise.all([
        db.select().from(attendance).where(inArray(attendance.sessionId, ids)),
        db
          .select({ s: attendanceSignatures, name: users.name })
          .from(attendanceSignatures)
          .innerJoin(users, eq(users.id, attendanceSignatures.userId))
          .where(inArray(attendanceSignatures.sessionId, ids)),
      ])
    : [[], []];
  const key = (sessionId: number, userId: number) => `${sessionId}:${userId}`;
  const mark = new Map(marks.map((m) => [key(m.sessionId, m.userId), m]));
  const studentSig = new Map(sigs.filter((g) => g.s.signerRole === "student").map((g) => [key(g.s.sessionId, g.s.userId), g.s.image]));
  const teacherSigs = new Map<number, { name: string; image: string }[]>();
  for (const g of sigs) {
    if (g.s.signerRole !== "teacher") continue;
    teacherSigs.set(g.s.sessionId, [...(teacherSigs.get(g.s.sessionId) ?? []), { name: g.name, image: g.s.image }]);
  }
  return { sessions, students, mark, studentSig, teacherSigs, key };
}

export const ID_TYPE_LABELS: Record<string, string> = { nric: "NRIC", fin: "FIN", passport: "Passport" };

/** Whether this viewer may see identity numbers: Admin and Principal only, never students or teachers. */
export function canSeeIdentity(roles: readonly string[]): boolean {
  return roles.includes("admin") || roles.includes("principal");
}

/** Identity documents of these users, e.g. "Passport E1234567". Call only after canSeeIdentity. */
export async function identityFor(userIds: number[]): Promise<Map<number, { doc: string; nationality: string }>> {
  if (!userIds.length) return new Map();
  const rows = await db
    .select({ id: users.id, idType: users.idType, idNumber: users.idNumber, nationality: users.nationality })
    .from(users)
    .where(inArray(users.id, userIds));
  return new Map(
    rows.map((r) => [
      r.id,
      { doc: r.idNumber ? `${ID_TYPE_LABELS[r.idType ?? ""] ?? ""} ${r.idNumber}`.trim() : "", nationality: r.nationality ?? "" },
    ]),
  );
}

/** "Day 3", or "Exam" when the session is titled as an exam or assessment. */
export function dayLabel(title: string | null, index: number): string {
  return title && /assessment|exam/i.test(title) ? "Exam" : `Day ${index + 1}`;
}

export const ORG_LEGAL_NAME = "Tertiary Infotech Academy Pte Ltd";
export const ORG_UEN = "201200696W";

/** "18:30" → "6:30 pm" */
export function time12(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
