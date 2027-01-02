/**
 * Data for the Student, Teacher and Admin Calendars: the class sessions in the
 * visible range, one event per session, and the classes they belong to. Only
 * the Admin Calendar asks for people (assigned teachers, students with their
 * Enrolment IDs), so the student and teacher pages never receive them.
 */
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, classSessions, studentContracts, users } from "@/db/schema";
import { calendarStatusGroup, type CalendarStatusGroup } from "@/lib/lms";
import { classProgress } from "@/lib/progress";

export type CalPerson = { name: string; email: string; phone: string | null };
export type CalStudent = CalPerson & {
  memberStatus: string;
  enrolmentId: string | null;
  enrolmentHref: string | null;
  contractStatus: string | null;
};
export type CalClass = {
  id: number;
  runCode: string;
  title: string;
  courseTitle: string;
  courseCode: string | null;
  mode: string;
  venue: string | null;
  meetingUrl: string | null;
  status: CalendarStatusGroup;
  href: string;
  teachers?: CalPerson[];
  students?: CalStudent[];
};
export type CalEvent = {
  id: number;
  date: string;
  start: string | null;
  end: string | null;
  sessionTitle: string | null;
  classId: number;
  dayNumber: number;
  totalDays: number;
  moduleNo: number;
};

export type ClassRow = {
  id: number;
  courseId: number;
  runCode: string;
  title: string | null;
  courseTitle: string;
  courseCode: string | null;
  mode: string;
  venue: string | null;
  meetingUrl: string | null;
  status: string;
};

export async function loadCalendar(
  rows: ClassRow[],
  range: { from: string; to: string },
  opts: { href: (id: number) => string; people?: "admin" | "teacher" },
): Promise<{ events: CalEvent[]; classes: CalClass[] }> {
  if (rows.length === 0) return { events: [], classes: [] };
  // Every session of these classes, so each event knows its day number in the class.
  const all = await db
    .select()
    .from(classSessions)
    .where(inArray(classSessions.classId, rows.map((r) => r.id)))
    .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id));
  const totals = new Map<number, number>();
  const dayNo = new Map<number, number>();
  for (const s of all) {
    const n = (totals.get(s.classId) ?? 0) + 1;
    totals.set(s.classId, n);
    dayNo.set(s.id, n);
  }
  const inRange = all.filter((s) => s.sessionDate >= range.from && s.sessionDate <= range.to);
  const ids = [...new Set(inRange.map((s) => s.classId))];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const progress = new Map(await Promise.all(ids.map(async (id) => [id, await classProgress(id, byId.get(id)!.courseId, null)] as const)));

  const events: CalEvent[] = inRange.map((s) => ({
    id: s.id,
    date: s.sessionDate,
    start: s.startTime,
    end: s.endTime,
    sessionTitle: s.title,
    classId: s.classId,
    dayNumber: dayNo.get(s.id) ?? 1,
    totalDays: totals.get(s.classId) ?? 1,
    moduleNo: progress.get(s.classId)?.moduleOfSession.get(s.id) ?? 0,
  }));

  const people = opts.people && ids.length ? await loadPeople(ids, opts.people === "admin") : null;
  const classes: CalClass[] = ids.map((id) => {
    const r = byId.get(id)!;
    return {
      id,
      runCode: r.runCode,
      title: r.title ?? r.courseTitle,
      courseTitle: r.courseTitle,
      courseCode: r.courseCode,
      mode: r.mode,
      venue: r.venue,
      meetingUrl: r.meetingUrl,
      status: calendarStatusGroup(r.status),
      href: opts.href(id),
      ...(people ? { teachers: people.teachers.get(id) ?? [], students: people.students.get(id) ?? [] } : {}),
    };
  });
  return { events, classes };
}

/**
 * Assigned teachers and students of each class; the Enrolment ID is the student's
 * contract number, given only to the Admin Calendar (`withEnrolment`).
 */
async function loadPeople(classIds: number[], withEnrolment: boolean) {
  const [members, contracts] = await Promise.all([
    db
      .select({
        classId: classMembers.classId,
        userId: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: classMembers.role,
        status: classMembers.status,
      })
      .from(classMembers)
      .innerJoin(users, eq(users.id, classMembers.userId))
      .where(inArray(classMembers.classId, classIds))
      .orderBy(asc(users.name)),
    withEnrolment
      ? db
          .select({ id: studentContracts.id, classId: studentContracts.classId, userId: studentContracts.userId, contractNo: studentContracts.contractNo, status: studentContracts.status })
          .from(studentContracts)
          .where(inArray(studentContracts.classId, classIds))
      : Promise.resolve([]),
  ]);
  const contractOf = new Map(contracts.map((c) => [`${c.classId}:${c.userId}`, c]));
  const teachers = new Map<number, CalPerson[]>();
  const students = new Map<number, CalStudent[]>();
  for (const m of members) {
    const person = { name: m.name, email: m.email, phone: m.phone };
    if (m.role === "teacher" && m.status === "enrolled") {
      teachers.set(m.classId, [...(teachers.get(m.classId) ?? []), person]);
    } else if (m.role === "student" && m.status !== "withdrawn" && m.status !== "walkin") {
      const c = contractOf.get(`${m.classId}:${m.userId}`);
      students.set(m.classId, [
        ...(students.get(m.classId) ?? []),
        { ...person, memberStatus: m.status, enrolmentId: c?.contractNo ?? null, enrolmentHref: c ? `/admin/enrolments/${c.id}` : null, contractStatus: c?.status ?? null },
      ]);
    }
  }
  return { teachers, students };
}
