/**
 * Certificates (as on the academy's sample certificate): one per module of the
 * course and a final certificate for the whole programme. They are generated
 * automatically when a class is marked completed, or by the teacher at any time.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courseModules, courses, settings, users } from "@/db/schema";
import { classRoster } from "@/lib/lms";
import { classProgress } from "@/lib/progress";

export const FINAL = 0;

/**
 * The awards for a class: each course module, then the final certificate. A
 * class that runs one module awards that module; the final certificate of the
 * course follows once the student holds every module's certificate, from
 * whichever classes they took them in.
 */
export async function classAwards(classId: number) {
  const [row] = await db
    .select({ runCode: classes.runCode, courseId: classes.courseId, courseTitle: courses.title, moduleId: classes.moduleId })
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
  const own = row.moduleId != null && mods.some((m) => m.id === row.moduleId) ? row.moduleId : null;
  return {
    runCode: row.runCode,
    courseId: row.courseId,
    ownModuleId: own,
    moduleIds: mods.map((m) => m.id),
    awards: [
      ...mods
        .map((m, i) => ({ moduleId: m.id, title: m.title, certNo: (uid: number) => `${row.runCode}-M${i + 1}-${uid}` }))
        .filter((a) => !own || a.moduleId === own),
      { moduleId: FINAL, title: row.courseTitle, certNo: (uid: number) => `${row.runCode}-${uid}` },
    ],
  };
}

/**
 * For a class of one module: may this student now receive the course's final
 * certificate? Yes when they hold every module's certificate (from any class of
 * the course) and no final certificate of the course yet.
 */
async function finalDue(plan: { courseId: number; moduleIds: number[] }, userId: number): Promise<boolean> {
  const held = await db
    .select({ moduleId: certificates.moduleId })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .where(and(eq(classes.courseId, plan.courseId), eq(certificates.userId, userId)));
  const ids = new Set(held.map((h) => h.moduleId));
  return !ids.has(FINAL) && plan.moduleIds.length > 0 && plan.moduleIds.every((id) => ids.has(id));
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
export async function generateCertificates(classId: number, issuedById: number | null, userIds?: number[], onlyModuleId?: number): Promise<number> {
  const plan = await classAwards(classId);
  if (!plan) return 0;
  const eligible = await eligibleStudents(classId);
  const target = userIds ? eligible.filter((u) => userIds.includes(u)) : eligible;
  let created = 0;
  for (const uid of target) {
    for (const a of plan.awards) {
      // One module's certificate only, when asked for from that module's class.
      if (onlyModuleId && a.moduleId !== onlyModuleId) continue;
      if (a.moduleId === FINAL && plan.ownModuleId && !(await finalDue(plan, uid))) continue;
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

/**
 * Issue what one student has earned so far, so certificates arrive module by
 * module over a course that runs for months:
 * - a module certificate once the module's sessions are over and the student is
 *   Competent in every exam of that module set for the class;
 * - the final certificate once every module certificate is held and the student
 *   is Competent in the exams of the whole course.
 * Safe to call on every page view (existing certificates are kept).
 */
export async function issueEarnedCertificates(classId: number, userId: number): Promise<number> {
  const plan = await classAwards(classId);
  if (!plan) return 0;
  if (!(await eligibleStudents(classId)).includes(userId)) return 0;
  const [cls] = await db.select({ courseId: classes.courseId }).from(classes).where(eq(classes.id, classId)).limit(1);
  const p = await classProgress(classId, cls.courseId, userId);
  const taught = p.modules.filter((m) => m.id !== FINAL && m.total > 0);
  const earned = taught.filter((m) => m.state === "done" && m.competent);
  const due = earned.filter((m) => !m.certificateId).map((m) => m.id);
  const everyModule = taught.length > 0 && earned.length === taught.length && p.modules.every((m) => m.id !== FINAL || m.state === "done");
  // A class of the whole course decides the final certificate here; a class of one module after its own certificate (below).
  if (!plan.ownModuleId && everyModule && p.finalExams.every((e) => e.result === "C") && !p.finalCertificateId) due.push(FINAL);
  let created = 0;
  for (const a of plan.awards.filter((x) => due.includes(x.moduleId) || (x.moduleId === FINAL && plan.ownModuleId))) {
    if (a.moduleId === FINAL && plan.ownModuleId && !(p.finalExams.every((e) => e.result === "C") && (await finalDue(plan, userId)))) continue;
    const rows = await db
      .insert(certificates)
      .values({ classId, userId, moduleId: a.moduleId, title: a.title, certNo: a.certNo(userId), issuedById: null })
      .onConflictDoNothing()
      .returning({ id: certificates.id });
    created += rows.length;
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
