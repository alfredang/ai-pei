import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { certificates, classes, courses } from "@/db/schema";
import { issueEarnedCertificates } from "@/lib/certificates";
import { memberClassIds } from "@/lib/lms";
import { mobileUser, unauthorised } from "@/lib/mobile-auth";

/** The user's own certificates: one per module, plus the final one. */
export async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  for (const classId of await memberClassIds(user.id, "student")) await issueEarnedCertificates(classId, user.id);
  const rows = await db
    .select({ cert: certificates, runCode: classes.runCode, courseTitle: courses.title })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(certificates.userId, user.id))
    .orderBy(desc(certificates.issuedAt));
  return NextResponse.json({
    certificates: rows.map((r) => ({
      id: r.cert.id,
      type: r.cert.moduleId === 0 ? "final" : "module",
      title: r.cert.title || r.courseTitle,
      courseTitle: r.courseTitle,
      runCode: r.runCode,
      certNo: r.cert.certNo,
      issuedAt: r.cert.issuedAt,
      webPath: `/lms/certificates/${r.cert.id}`,
    })),
  });
}
