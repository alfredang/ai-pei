/**
 * Minutes of the Academic Board and the Examination Board. "Generate" drafts a
 * set of minutes from the LMS records of a period (courses, enrolments,
 * attendance, assessments, feedback, certificates) under each board's standing
 * agenda; the Principal reviews, edits and signs them. Signed minutes are
 * frozen. Figures only: no student is named.
 */
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  attendance,
  boardMinutes,
  certificates,
  classes,
  classFeedback,
  classMembers,
  classSessions,
  courses,
  examSubmissions,
  type MinuteItem,
} from "@/db/schema";
import { getBoardMembers } from "@/lib/boards";
import { readSettings } from "@/lib/staff-settings";

export type BoardKind = "academic" | "examination" | "joint";
export const BOARD_LABEL: Record<BoardKind, string> = {
  academic: "Academic Board",
  examination: "Examination Board",
  joint: "Academic Board and Examination Board",
};
export const isBoardKind = (v: unknown): v is BoardKind => v === "academic" || v === "examination" || v === "joint";
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const MAX_ITEMS = 16;

const n = (v: unknown) => Number(v ?? 0);
const day = (col: unknown) => sql<string>`to_char(${col} at time zone 'UTC' at time zone 'Asia/Singapore', 'YYYY-MM-DD')`;
const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

async function periodFigures(from: string, to: string) {
  const between = (col: unknown) => sql`${day(col)} between ${from} and ${to}`;
  const [[course], newCourses, [cls], [enrol], att, [exam], [fb], [cert]] = await Promise.all([
    db.select({ published: sql<number>`count(*) filter (where ${courses.status} = 'published')::int`, total: sql<number>`count(*)::int` }).from(courses),
    db.select({ title: courses.title }).from(courses).where(between(courses.createdAt)).orderBy(courses.title),
    db
      .select({
        started: sql<number>`count(*) filter (where ${classes.startDate} between ${from} and ${to})::int`,
        ended: sql<number>`count(*) filter (where ${classes.endDate} between ${from} and ${to})::int`,
      })
      .from(classes),
    db
      .select({
        enrolled: sql<number>`count(*) filter (where ${classMembers.status} <> 'withdrawn')::int`,
        withdrawn: sql<number>`count(*) filter (where ${classMembers.status} = 'withdrawn')::int`,
      })
      .from(classMembers)
      .where(and(eq(classMembers.role, "student"), between(classMembers.joinedAt))),
    db
      .select({ status: attendance.status, c: sql<number>`count(*)::int` })
      .from(attendance)
      .innerJoin(classSessions, eq(classSessions.id, attendance.sessionId))
      .where(and(gte(classSessions.sessionDate, from), lte(classSessions.sessionDate, to)))
      .groupBy(attendance.status),
    db
      .select({
        submitted: sql<number>`count(*)::int`,
        competent: sql<number>`count(*) filter (where ${examSubmissions.result} = 'C')::int`,
        nyc: sql<number>`count(*) filter (where ${examSubmissions.result} = 'NYC')::int`,
        pending: sql<number>`count(*) filter (where ${examSubmissions.result} is null)::int`,
      })
      .from(examSubmissions)
      .where(between(examSubmissions.submittedAt)),
    db
      .select({ responses: sql<number>`count(*)::int`, avg: sql<number>`coalesce(round(avg(${classFeedback.rating})::numeric, 1), 0)::float` })
      .from(classFeedback)
      .where(between(classFeedback.createdAt)),
    db.select({ issued: sql<number>`count(*)::int` }).from(certificates).where(between(certificates.issuedAt)),
  ]);
  const attTotal = att.reduce((a, r) => a + n(r.c), 0);
  const attended = att.filter((r) => r.status === "present" || r.status === "late").reduce((a, r) => a + n(r.c), 0);
  return { course, newCourses, cls, enrol, attTotal, attended, exam, fb, cert };
}

/** The standing agenda of each board, filled with the period's figures. */
export async function draftItems(board: BoardKind, from: string, to: string): Promise<MinuteItem[]> {
  const f = await periodFigures(from, to);
  const period = `${longDate(from)} to ${longDate(to)}`;
  const item = (title: string, discussion: string, action = "", owner = "", due = ""): MinuteItem => ({ title, discussion, action, owner, due });
  const rate = f.attTotal ? `${Math.round((f.attended / f.attTotal) * 100)}%` : null;

  const academic: MinuteItem[] = [
    item(
      "Course portfolio",
      `The academy has ${n(f.course?.published)} published course(s) out of ${n(f.course?.total)} in the LMS. ` +
        (f.newCourses.length
          ? `Added in the period (${period}): ${f.newCourses.map((c) => c.title).join("; ")}. The Board reviewed the course write-up, entry requirements and graduation requirements of each new course.`
          : `No course was added in the period (${period}).`),
    ),
    item(
      "Enrolment and classes",
      `In the period, ${n(f.cls?.started)} class(es) started and ${n(f.cls?.ended)} ended. ${n(f.enrol?.enrolled)} student place(s) were taken up` +
        (n(f.enrol?.withdrawn) ? `, and ${n(f.enrol?.withdrawn)} student(s) withdrew.` : ", with no withdrawal."),
    ),
    item(
      "Attendance",
      rate
        ? `Attendance for the sessions in the period was ${rate} (${f.attended} of ${f.attTotal} marks present or late). The signed attendance sheets are kept in the LMS.`
        : "No attendance was recorded for sessions in the period.",
    ),
    item(
      "Student feedback and curriculum review",
      n(f.fb?.responses)
        ? `${n(f.fb?.responses)} course feedback response(s) were received, with an average rating of ${n(f.fb?.avg).toFixed(1)} out of 5. The Board reviewed the comments for curriculum and delivery improvements.`
        : "No course feedback was received in the period.",
    ),
  ];
  const examination: MinuteItem[] = [
    item(
      "Assessments conducted and results",
      n(f.exam?.submitted)
        ? `${n(f.exam?.submitted)} assessment submission(s) were received in the period: ${n(f.exam?.competent)} Competent, ${n(f.exam?.nyc)} Not Yet Competent and ${n(f.exam?.pending)} waiting to be graded. The Board reviewed the results and the marking for consistency.`
        : "No assessment was submitted in the period.",
      n(f.exam?.pending) ? "Complete the outstanding grading." : "",
    ),
    item("Moderation of assessment papers", "The Board reviewed the assessment papers and marking guides in use for validity and consistency."),
    item("Appeals", "No examination or assessment appeal is recorded in the LMS for the period. Record here any appeal received by other means, with its outcome."),
    item("Certificates", `${n(f.cert?.issued)} certificate(s) were issued in the period to students who met the graduation requirements.`),
  ];

  const body = board === "academic" ? academic : board === "examination" ? examination : [...academic, ...examination];
  return [
    item("Confirmation of the minutes of the previous meeting", "The minutes of the previous meeting were read and confirmed as a true record."),
    ...body,
    item("Any other business", "There being no other business, the meeting was closed."),
  ];
}

export async function nextRefNo(meetingDate: string): Promise<string> {
  const year = meetingDate.slice(0, 4);
  const rows = await db.select({ refNo: boardMinutes.refNo }).from(boardMinutes).where(sql`${boardMinutes.refNo} like ${`AEB-${year}-%`}`);
  const max = rows.reduce((m, r) => Math.max(m, Number(r.refNo.split("-")[2]) || 0), 0);
  return `AEB-${year}-${String(max + 1).padStart(2, "0")}`;
}

/** The day after the last meeting of this board, or 3 months before `meetingDate`. */
export async function defaultPeriodStart(board: BoardKind, meetingDate: string): Promise<string> {
  const [last] = await db
    .select({ d: boardMinutes.meetingDate })
    .from(boardMinutes)
    .where(and(eq(boardMinutes.board, board), sql`${boardMinutes.meetingDate} < ${meetingDate}`))
    .orderBy(desc(boardMinutes.meetingDate))
    .limit(1);
  const d = new Date(`${last?.d ?? meetingDate}T00:00:00Z`);
  if (last) d.setUTCDate(d.getUTCDate() + 1);
  else d.setUTCMonth(d.getUTCMonth() - 3);
  return d.toISOString().slice(0, 10);
}

/** Who chairs and who sits on the boards, for a new set of minutes. */
export async function defaultPeople() {
  const [members, s] = await Promise.all([getBoardMembers(), readSettings(["principal_name", "principal_title"] as const)]);
  return {
    chair: s.principal_name || members[0]?.name || "",
    chairTitle: s.principal_title || "Principal",
    attendees: members.map((m) => m.name).join("\n"),
  };
}
