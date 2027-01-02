/**
 * Data for the signed attendance sheet (one page per class day, as on ai-mms)
 * and the Excel download. Walk-ins are on the record, so they are listed too.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { attendance, attendanceSignatures, classMembers, classSessions, users } from "@/db/schema";
import { classRoster } from "@/lib/lms";
import { sessionLabels } from "@/lib/session-labels";

export async function attendanceSheetData(classId: number) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const students = (await classRoster(classId, { walkins: true }))
    .filter((r) => r.role === "student" && r.status !== "withdrawn")
    .sort((a, b) => a.name.localeCompare(b.name));
  const ids = sessions.map((s) => s.id);
  const [marks, sigs, teachers] = await Promise.all([
    ids.length ? db.select().from(attendance).where(inArray(attendance.sessionId, ids)) : [],
    ids.length
      ? db
          .select({ s: attendanceSignatures, name: users.name })
          .from(attendanceSignatures)
          .innerJoin(users, eq(users.id, attendanceSignatures.userId))
          .where(inArray(attendanceSignatures.sessionId, ids))
      : [],
    db
      .select({ name: users.name })
      .from(classMembers)
      .innerJoin(users, eq(users.id, classMembers.userId))
      .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled")))
      .orderBy(asc(classMembers.id)),
  ]);
  const key = (sessionId: number, userId: number) => `${sessionId}:${userId}`;
  const mark = new Map(marks.map((m) => [key(m.sessionId, m.userId), m]));
  const studentSig = new Map(sigs.filter((g) => g.s.signerRole === "student").map((g) => [key(g.s.sessionId, g.s.userId), g.s.image]));
  const teacherSigs = new Map<number, { name: string; image: string }[]>();
  for (const g of sigs) {
    if (g.s.signerRole !== "teacher") continue;
    teacherSigs.set(g.s.sessionId, [...(teacherSigs.get(g.s.sessionId) ?? []), { name: g.name, image: g.s.image }]);
  }
  return { sessions, students, mark, studentSig, teacherSigs, key, teachers: teachers.map((t) => t.name), labels: sessionLabels(sessions) };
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

export const ORG_LEGAL_NAME = "Tertiary Infotech Academy Pte Ltd";
export const ORG_UEN = "201200696W";
