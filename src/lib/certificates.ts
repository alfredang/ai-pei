/**
 * Certificates (as on the academy's sample certificate): one per module of the
 * course and a final certificate for the whole programme. They are generated
 * automatically when a class is marked completed, or by the teacher at any time.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courseModules, courses, settings, users } from "@/db/schema";
import { classRoster } from "@/lib/lms";

export const FINAL = 0;

/** The awards for a class: each course module, then the final certificate. */
export async function classAwards(classId: number) {
  const [row] = await db
    .select({ runCode: classes.runCode, courseId: classes.courseId, courseTitle: courses.title })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(classes.id, classId))
    .limit(1);
  if (!row) return null;
  const mods = await db
    .select({ id: courseModules.id, title: courseModules.title })
    .from(courseModules)
    .where(eq(courseModules.courseId, row.courseId))
    .orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
  return {
    runCode: row.runCode,
    awards: [
      ...mods.map((m, i) => ({ moduleId: m.id, title: m.title, certNo: (uid: number) => `${row.runCode}-M${i + 1}-${uid}` })),
      { moduleId: FINAL, title: row.courseTitle, certNo: (uid: number) => `${row.runCode}-${uid}` },
    ],
  };
}

/** Students who may receive certificates: enrolled or completed. */
export async function eligibleStudents(classId: number): Promise<number[]> {
  return (await classRoster(classId))
    .filter((r) => r.role === "student" && (r.status === "enrolled" || r.status === "completed"))
    .map((r) => r.userId);
}

/**
 * Issue every module certificate and the final certificate to these students
 * (all eligible students when userIds is omitted). Existing ones are kept.
 * Returns how many were created.
 */
export async function generateCertificates(classId: number, issuedById: number | null, userIds?: number[]): Promise<number> {
  const plan = await classAwards(classId);
  if (!plan) return 0;
  const eligible = await eligibleStudents(classId);
  const target = userIds ? eligible.filter((u) => userIds.includes(u)) : eligible;
  let created = 0;
  for (const uid of target) {
    for (const a of plan.awards) {
      const rows = await db
        .insert(certificates)
        .values({ classId, userId: uid, moduleId: a.moduleId, title: a.title, certNo: a.certNo(uid), issuedById })
        .onConflictDoNothing()
        .returning({ id: certificates.id });
      created += rows.length;
    }
  }
  return created;
}

/** Remove a student's certificates for a class. */
export async function revokeCertificates(classId: number, userId: number) {
  await db.delete(certificates).where(and(eq(certificates.classId, classId), eq(certificates.userId, userId)));
}

/** Who signs certificates: Company Settings → Principal, else a Principal user. */
export async function certificateSignatory(): Promise<{ name: string; title: string; signatureUrl: string }> {
  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, ["principal_name", "principal_title", "principal_signature_url"]));
  const get = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return typeof v === "string" ? v : "";
  };
  let name = get("principal_name");
  if (!name) {
    const [p] = await db
      .select({ name: users.name })
      .from(users)
      .where(and(eq(users.active, true), sql`${users.roles} @> ARRAY['principal']::text[]`))
      .orderBy(asc(users.id))
      .limit(1);
    name = p?.name ?? "";
  }
  return { name, title: get("principal_title") || "Principal", signatureUrl: get("principal_signature_url") };
}

/** Certificates of one student in one class, modules first. */
export async function studentCertificates(classId: number, userId: number) {
  return db
    .select()
    .from(certificates)
    .where(and(eq(certificates.classId, classId), eq(certificates.userId, userId)))
    .orderBy(sql`${certificates.moduleId} = 0`, asc(certificates.id));
}

export async function certificatesForClass(classId: number, userIds: number[]) {
  if (!userIds.length) return [];
  return db.select().from(certificates).where(and(eq(certificates.classId, classId), inArray(certificates.userId, userIds)));
}
