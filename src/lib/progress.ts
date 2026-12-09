/**
 * Module progress of a class: which sessions belong to which course module,
 * how far the class has got, and (for one student) attendance, exam results
 * and certificates per module. The courses run for months, so this is what the
 * student's timeline and calendar are drawn from.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { lessonSlots } from "@/lib/course-topics";
import { attendance, certificates, classExams, classSessions, classes, courseLessons, courseModules, examSubmissions, exams } from "@/db/schema";
import { todaySgt } from "@/lib/lms";

export type ModuleState = "upcoming" | "current" | "done";

export type ModuleProgress = {
  id: number; // course module id; 0 = sessions not tied to a module
  no: number; // 1-based position in the course
  title: string;
  start: string | null;
  end: string | null;
  total: number; // sessions
  held: number; // sessions up to today
  attended: number; // present or late (student view)
  state: ModuleState;
  exams: { id: number; title: string; result: string | null }[]; // exams of this module set for the class
  competent: boolean; // every exam of the module is Competent (true when it has none)
  certificateId: number | null;
};

export type ClassProgress = {
  modules: ModuleProgress[]; // a class of one module holds that module only
  moduleCount: number; // modules of the whole course
  ownModuleId: number | null; // the module this class runs; null = the whole course
  moduleOfSession: Map<number, number>; // session id → module no
  totalSessions: number;
  heldSessions: number;
  percent: number;
  start: string | null;
  end: string | null;
  finalExams: { id: number; title: string; result: string | null }[];
  finalCertificateId: number | null;
};

export async function classProgress(classId: number, courseId: number, userId: number | null): Promise<ClassProgress> {
  const today = todaySgt();
  const [mods, allLessons, sessions, setExams, [cls]] = await Promise.all([
    db.select({ id: courseModules.id, title: courseModules.title }).from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    db.select({ id: courseLessons.id, moduleId: courseLessons.moduleId, durationMinutes: courseLessons.durationMinutes }).from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id)),
    db
      .select({ id: exams.id, title: exams.title, moduleId: exams.moduleId })
      .from(classExams)
      .innerJoin(exams, eq(exams.id, classExams.examId))
      .where(eq(classExams.classId, classId))
      .orderBy(asc(exams.id)),
    db.select({ moduleId: classes.moduleId }).from(classes).where(eq(classes.id, classId)).limit(1),
  ]);
  // A class that runs one module follows that module's lessons only.
  const own = cls?.moduleId != null && mods.some((m) => m.id === cls.moduleId) ? cls.moduleId : null;
  const lessons = own ? allLessons.filter((l) => l.moduleId === own) : allLessons;
  const sessionIds = sessions.map((s) => s.id);
  const [marks, subs, certs] = userId
    ? await Promise.all([
        sessionIds.length
          ? db.select({ sessionId: attendance.sessionId, status: attendance.status }).from(attendance).where(and(eq(attendance.userId, userId), inArray(attendance.sessionId, sessionIds)))
          : [],
        db.select({ examId: examSubmissions.examId, result: examSubmissions.result }).from(examSubmissions).where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.userId, userId))),
        db.select({ id: certificates.id, moduleId: certificates.moduleId }).from(certificates).where(and(eq(certificates.classId, classId), eq(certificates.userId, userId))),
      ])
    : [[], [], []];
  const attendedIds = new Set(marks.filter((m) => m.status === "present" || m.status === "late").map((m) => m.sessionId));
  const resultOf = new Map(subs.map((s) => [s.examId, s.result]));
  const certOf = new Map(certs.map((c) => [c.moduleId, c.id]));
  const moduleOfLesson = new Map(lessons.map((l) => [l.id, l.moduleId ?? 0]));
  const slots = lessonSlots(lessons);
  const examRow = (e: { id: number; title: string }) => ({ id: e.id, title: e.title, result: resultOf.get(e.id) ?? null });

  // A session belongs to its own module (an exam session), else to its lesson's
  // module; older timetables (no lesson id) follow the lesson order they were generated in.
  const moduleIdOf = (s: (typeof sessions)[number], i: number): number =>
    s.moduleId != null && mods.some((m) => m.id === s.moduleId)
      ? s.moduleId
      : s.lessonId != null && moduleOfLesson.has(s.lessonId) ? moduleOfLesson.get(s.lessonId)! : (slots[i]?.moduleId ?? own ?? 0);

  const buckets = new Map<number, (typeof sessions)[number][]>();
  sessions.forEach((s, i) => {
    const id = moduleIdOf(s, i);
    buckets.set(id, [...(buckets.get(id) ?? []), s]);
  });

  const moduleOfSession = new Map<number, number>();
  const build = (id: number, no: number, title: string): ModuleProgress => {
    const list = buckets.get(id) ?? [];
    list.forEach((s) => moduleOfSession.set(s.id, no));
    const held = list.filter((s) => s.sessionDate <= today).length;
    const done = list.length > 0 && list.every((s) => s.sessionDate < today);
    const mine = setExams.filter((e) => e.moduleId === id && id !== 0).map(examRow);
    return {
      id,
      no,
      title,
      start: list[0]?.sessionDate ?? null,
      end: list[list.length - 1]?.sessionDate ?? null,
      total: list.length,
      held,
      attended: list.filter((s) => attendedIds.has(s.id)).length,
      state: done ? "done" : held > 0 ? "current" : "upcoming",
      exams: mine,
      competent: mine.every((e) => e.result === "C"),
      certificateId: id === 0 ? null : (certOf.get(id) ?? null),
    };
  };
  const modules = mods.map((m, i) => ({ m, no: i + 1 })).filter(({ m }) => !own || m.id === own).map(({ m, no }) => build(m.id, no, m.title));
  if ((buckets.get(0) ?? []).length) modules.push(build(0, modules.length + 1, "Other sessions"));

  const heldSessions = sessions.filter((s) => s.sessionDate <= today).length;
  return {
    modules,
    moduleCount: mods.length,
    ownModuleId: own,
    moduleOfSession,
    totalSessions: sessions.length,
    heldSessions,
    percent: sessions.length ? Math.round((heldSessions / sessions.length) * 100) : 0,
    start: sessions[0]?.sessionDate ?? null,
    end: sessions[sessions.length - 1]?.sessionDate ?? null,
    finalExams: setExams.filter((e) => e.moduleId == null).map(examRow),
    finalCertificateId: certOf.get(0) ?? null,
  };
}
