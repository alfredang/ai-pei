/**
 * Facts for the Principal's analytics dashboard (`/admin`, Admin and Principal
 * views). The server sends small dated facts; the dashboard filters them by
 * period and course in the browser, so changing a filter needs no round trip.
 * Nothing here identifies a person: counts, amounts and course ids only.
 */
import { db } from "@/db";
import {
  attendance,
  certificates,
  classes,
  classFeedback,
  classMembers,
  classSessions,
  courses,
  examSubmissions,
  invoices,
  leads,
  studentContracts,
} from "@/db/schema";
import { and, eq, isNotNull, sql, ne } from "drizzle-orm";

export type AnalyticsFacts = {
  /** Today in Singapore, YYYY-MM-DD: the dashboard's "now". */
  today: string;
  courses: { id: number; title: string }[];
  /** One per student place. d = joined, c = course, s = enrolled | pending | withdrawn | completed */
  enrolments: { d: string; c: number; s: string }[];
  /** d = issued, p = paid on, a = cents, s = unpaid | paid | void, c = course (0 = none) */
  invoices: { d: string; p: string | null; a: number; s: string; c: number }[];
  /** Attendance marks grouped by session day, course and status. */
  attendance: { d: string; c: number; s: string; n: number }[];
  /** Graded exam submissions. r = C | NYC */
  exams: { d: string; c: number; r: string }[];
  /** Course feedback, r = 1 to 5. */
  feedback: { d: string; c: number; r: number }[];
  certificates: { d: string; c: number }[];
  /** s = draft | sent | signed | void */
  contracts: { d: string; c: number; s: string }[];
  leads: { d: string; src: string; s: string }[];
  classes: {
    id: number;
    c: number;
    run: string;
    title: string;
    start: string | null;
    end: string | null;
    status: string;
    students: number;
  }[];
};

/** A timestamp column as a Singapore calendar day. */
const sgDay = (col: unknown) => sql<string>`to_char(${col} at time zone 'UTC' at time zone 'Asia/Singapore', 'YYYY-MM-DD')`;

export async function getAnalyticsFacts(): Promise<AnalyticsFacts> {
  const [
    courseRows,
    enrolmentRows,
    invoiceRows,
    attendanceRows,
    examRows,
    feedbackRows,
    certificateRows,
    contractRows,
    leadRows,
    classRows,
    [{ today }],
  ] = await Promise.all([
    db.select({ id: courses.id, title: courses.title }).from(courses).orderBy(courses.sortOrder, courses.title),
    db
      .select({ d: sgDay(classMembers.joinedAt), c: classes.courseId, s: classMembers.status })
      .from(classMembers)
      .innerJoin(classes, eq(classes.id, classMembers.classId))
      .where(and(eq(classMembers.role, "student"), ne(classMembers.status, "walkin"))),
    db
      .select({
        d: invoices.issuedOn,
        p: invoices.paidOn,
        a: invoices.amountCents,
        s: invoices.status,
        c: sql<number>`coalesce(${classes.courseId}, 0)::int`,
      })
      .from(invoices)
      .leftJoin(classes, eq(classes.id, invoices.classId)),
    db
      .select({
        d: classSessions.sessionDate,
        c: classes.courseId,
        s: attendance.status,
        n: sql<number>`count(*)::int`,
      })
      .from(attendance)
      .innerJoin(classSessions, eq(classSessions.id, attendance.sessionId))
      .innerJoin(classes, eq(classes.id, classSessions.classId))
      .groupBy(classSessions.sessionDate, classes.courseId, attendance.status),
    db
      .select({ d: sgDay(examSubmissions.submittedAt), c: classes.courseId, r: sql<string>`${examSubmissions.result}` })
      .from(examSubmissions)
      .innerJoin(classes, eq(classes.id, examSubmissions.classId))
      .where(isNotNull(examSubmissions.result)),
    db
      .select({ d: sgDay(classFeedback.createdAt), c: classes.courseId, r: classFeedback.rating })
      .from(classFeedback)
      .innerJoin(classes, eq(classes.id, classFeedback.classId)),
    db
      .select({ d: sgDay(certificates.issuedAt), c: classes.courseId })
      .from(certificates)
      .innerJoin(classes, eq(classes.id, certificates.classId)),
    db
      .select({ d: sgDay(studentContracts.createdAt), c: classes.courseId, s: studentContracts.status })
      .from(studentContracts)
      .innerJoin(classes, eq(classes.id, studentContracts.classId)),
    db
      .select({ d: sgDay(leads.createdAt), src: sql<string>`coalesce(${leads.source}, 'unknown')`, s: sql<string>`${leads.status}::text` })
      .from(leads),
    db
      .select({
        id: classes.id,
        c: classes.courseId,
        run: classes.runCode,
        title: sql<string>`coalesce(${classes.title}, ${courses.title})`,
        start: classes.startDate,
        end: classes.endDate,
        status: classes.status,
        students: sql<number>`(select count(*) from ${classMembers} where ${and(
          eq(classMembers.classId, classes.id),
          eq(classMembers.role, "student"),
          sql`${classMembers.status} not in ('withdrawn','walkin')`,
        )})::int`,
      })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .orderBy(classes.startDate),
    db.execute<{ today: string }>(sql`select to_char(now() at time zone 'Asia/Singapore', 'YYYY-MM-DD') as today`).then((r) => {
      const rows = (r as unknown as { rows?: { today: string }[] }).rows ?? (r as unknown as { today: string }[]);
      return rows;
    }),
  ]);

  return {
    today,
    courses: courseRows,
    enrolments: enrolmentRows,
    invoices: invoiceRows,
    attendance: attendanceRows,
    exams: examRows,
    feedback: feedbackRows,
    certificates: certificateRows,
    contracts: contractRows,
    leads: leadRows,
    classes: classRows,
  };
}
