import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { announcements, attendance, classSessions, courseMaterials } from "@/db/schema";
import { canTeach, getClassForUser } from "@/lib/lms";
import { mobileUser, unauthorised } from "@/lib/mobile-auth";
import { classProgress } from "@/lib/progress";

/** One class: details, module progress, timetable, announcements and courseware. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  const found = await getClassForUser(Number((await params).id), user);
  if (!found) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  const { cls, course, view } = found;
  const studentId = view === "student" ? user.id : null;

  const [progress, sessions, notices, materials, marks] = await Promise.all([
    classProgress(cls.id, cls.courseId, studentId),
    db.select().from(classSessions).where(eq(classSessions.classId, cls.id)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id)),
    db.select().from(announcements).where(eq(announcements.classId, cls.id)).orderBy(desc(announcements.createdAt)).limit(30),
    db.select().from(courseMaterials).where(eq(courseMaterials.courseId, cls.courseId)).orderBy(asc(courseMaterials.sortOrder), asc(courseMaterials.id)),
    studentId
      ? db
          .select({ sessionId: attendance.sessionId, status: attendance.status })
          .from(attendance)
          .innerJoin(classSessions, eq(classSessions.id, attendance.sessionId))
          .where(and(eq(classSessions.classId, cls.id), eq(attendance.userId, studentId)))
      : [],
  ]);
  const markOf = new Map(marks.map((m) => [m.sessionId, m.status]));

  return NextResponse.json({
    view,
    class: {
      id: cls.id,
      runCode: cls.runCode,
      title: cls.title || course.title,
      courseTitle: course.title,
      status: cls.status,
      mode: cls.mode,
      startDate: cls.startDate,
      endDate: cls.endDate,
      schedule: cls.schedule,
      venue: cls.venue,
      meetingUrl: cls.meetingUrl,
      whatsappUrl: cls.whatsappUrl,
    },
    progress: {
      percent: progress.percent,
      totalSessions: progress.totalSessions,
      heldSessions: progress.heldSessions,
      modules: progress.modules,
      finalExams: progress.finalExams,
      finalCertificateId: progress.finalCertificateId,
    },
    sessions: sessions.map((s) => ({
      id: s.id,
      date: s.sessionDate,
      startTime: s.startTime,
      endTime: s.endTime,
      title: s.title,
      moduleNo: progress.moduleOfSession.get(s.id) ?? null,
      attendance: studentId ? (markOf.get(s.id) ?? null) : undefined,
    })),
    announcements: notices.map((a) => ({ id: a.id, title: a.title, body: a.body, linkUrl: a.linkUrl, createdAt: a.createdAt })),
    // Teacher-only materials never reach a student's app.
    materials: materials.filter((m) => m.audience !== "teacher" || canTeach(view)).map((m) => ({ id: m.id, title: m.title, url: m.url, audience: m.audience })),
  });
}
