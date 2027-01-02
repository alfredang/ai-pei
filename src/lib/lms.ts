/**
 * LMS access and queries for the /lms portal.
 *
 * Class membership is decided here only:
 * - a student sees a class when enrolled (or completed) in it;
 * - a teacher sees a class once an admin has approved them (status enrolled);
 * - an admin or the principal sees every class, with the teacher's tools.
 */
import { redirect } from "next/navigation";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, courses, users } from "@/db/schema";
import { getCurrentUser, type CurrentUser } from "@/lib/session";
import { canUsePortal, overseesAllClasses } from "@/lib/roles";

export type ClassView = "student" | "teacher" | "admin";

export const CLASS_STATUSES = ["scheduled", "confirmed", "ongoing", "completed", "cancelled"] as const;
export const MEMBER_STATUSES = ["enrolled", "pending", "withdrawn", "completed"] as const;
// "late" and "excused" are no longer given (marking is Present or Absent, as on ai-mms);
// older stored marks keep them, and read as present and absent.
export const isPresentMark = (status: string | null | undefined) => status === "present" || status === "late";

/**
 * A walk-in: someone who checked in (or was added on the attendance page) without
 * being enrolled. Kept on the attendance record only: every access, email,
 * calendar, certificate and count query takes enrolled (or completed) members,
 * and classRoster leaves walk-ins out unless asked.
 */
export const WALKIN = "walkin";

/**
 * The Student and Teacher Calendars show confirmed classes only: confirmed, and
 * the confirmed classes now running (ongoing) or finished (completed). A
 * scheduled class is still pending; the Admin Calendar shows every status.
 */
export const CONFIRMED_CLASS_STATUSES = ["confirmed", "ongoing", "completed"] as const;
export const isConfirmedClass = (status: string) => (CONFIRMED_CLASS_STATUSES as readonly string[]).includes(status);
/** The Admin Calendar's three groups of class status. */
export type CalendarStatusGroup = "confirmed" | "pending" | "cancelled";
export const calendarStatusGroup = (status: string): CalendarStatusGroup =>
  status === "cancelled" ? "cancelled" : isConfirmedClass(status) ? "confirmed" : "pending";

/** The signed-in portal user, or a redirect to the LMS sign-in. */
export async function requirePortalUser(next = "/lms"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/studentlogin?next=${encodeURIComponent(next)}`);
  if (!canUsePortal(user.roles)) redirect("/studentlogin?error=not-authorized");
  return user;
}

/** Classes for the user's current view (student, teacher, or all for admin). */
export async function listMyClasses(user: CurrentUser) {
  const view = user.activeRole;
  const base = db
    .select({
      id: classes.id,
      runCode: classes.runCode,
      title: classes.title,
      startDate: classes.startDate,
      endDate: classes.endDate,
      schedule: classes.schedule,
      mode: classes.mode,
      meetingUrl: classes.meetingUrl,
      venue: classes.venue,
      status: classes.status,
      courseId: classes.courseId,
      courseTitle: courses.title,
      courseSlug: courses.slug,
      courseCode: courses.courseCode,
    })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId));

  if ((view === "admin" || view === "principal") && overseesAllClasses(user.roles)) {
    return base.orderBy(desc(classes.startDate));
  }
  const memberRole = view === "teacher" ? "teacher" : "student";
  const statuses = ["enrolled", "completed"];
  const ids = await db
    .select({ classId: classMembers.classId })
    .from(classMembers)
    .where(
      and(
        eq(classMembers.userId, user.id),
        eq(classMembers.role, memberRole),
        inArray(classMembers.status, statuses),
      ),
    );
  if (ids.length === 0) return [];
  return base
    .where(inArray(classes.id, ids.map((r) => r.classId)))
    .orderBy(desc(classes.startDate));
}

/**
 * Load a class the user may open, and how they see it. Returns null when the
 * user has no access (callers should 404 so class ids are not probed).
 */
export async function getClassForUser(classId: number, user: CurrentUser) {
  if (!Number.isFinite(classId)) return null;
  const [row] = await db
    .select({ cls: classes, course: courses })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(classes.id, classId))
    .limit(1);
  if (!row) return null;

  const memberships = await db
    .select({ role: classMembers.role, status: classMembers.status })
    .from(classMembers)
    .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, user.id)));

  const isTeacher = memberships.some((m) => m.role === "teacher" && (m.status === "enrolled" || m.status === "completed"));
  const isStudent = memberships.some((m) => m.role === "student" && (m.status === "enrolled" || m.status === "completed"));

  let view: ClassView | null = null;
  // The active "View As" role wins over the memberships: a teacher of this class
  // who views as Student, Admin or Principal sees that view.
  const overseeing = (user.activeRole === "admin" || user.activeRole === "principal") && overseesAllClasses(user.roles);
  if (isStudent && user.activeRole === "student") view = "student";
  else if (overseeing) view = "admin";
  else if (isTeacher) view = "teacher";
  else if (overseesAllClasses(user.roles)) view = "admin";
  else if (isStudent) view = "student";
  if (!view) return null;
  return { ...row, view };
}

export function canTeach(view: ClassView): boolean {
  return view === "teacher" || view === "admin";
}

/** Everyone in a class with their membership, for rosters. Walk-ins only when asked (attendance). */
export async function classRoster(classId: number, opts: { walkins?: boolean } = {}) {
  return db
    .select({
      memberId: classMembers.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: classMembers.role,
      status: classMembers.status,
      joinedAt: classMembers.joinedAt,
    })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(eq(classMembers.classId, classId), opts.walkins ? undefined : ne(classMembers.status, WALKIN)))
    .orderBy(asc(classMembers.role), asc(users.name));
}

/** "C" + 6 digits, unique. */
/**
 * Course Run ID (owner's rule, 11 Dec 2026): <Course Code>-<MM>-<YYYY> of the start
 * month, e.g. TGS-2026065022-01-2027, as on the registration page. Upper case, as
 * registration upper-cases what the student types. Null without a real code or a start date.
 */
export function courseRunId(courseCode: string | null | undefined, startIso: string | null | undefined): string | null {
  const code = (courseCode ?? "").trim().toUpperCase();
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(startIso ?? "");
  if (!code || /X{3,}/.test(code) || !m) return null;
  return `${code}-${m[2]}-${m[1]}`;
}

/** A free Course Run ID: the course's own format when it has a code and a start date (a second run that month adds -2, -3…), else C######. */
export async function nextRunCode(course?: { courseCode: string | null; startDate: string | null }): Promise<string> {
  const base = courseRunId(course?.courseCode, course?.startDate);
  if (base) {
    for (let n = 1; n < 20; n++) {
      const code = n === 1 ? base : `${base}-${n}`;
      const [hit] = await db.select({ id: classes.id }).from(classes).where(eq(classes.runCode, code)).limit(1);
      if (!hit) return code;
    }
  }
  for (let i = 0; i < 20; i++) {
    const code = `C${String(Math.floor(100000 + Math.random() * 900000))}`;
    const [hit] = await db.select({ id: classes.id }).from(classes).where(eq(classes.runCode, code)).limit(1);
    if (!hit) return code;
  }
  throw new Error("Could not allocate a Course Run ID");
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "";
  const dt = new Date(`${d}T00:00:00+08:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" });
}

export function dateRange(a?: string | null, b?: string | null): string {
  if (a && b && a !== b) return `${formatDate(a)} – ${formatDate(b)}`;
  return formatDate(a || b);
}

/** Today's date in Singapore as YYYY-MM-DD. */
export function todaySgt(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });
}

/** "1 lesson", "2 lessons". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "S$1,250.00" from integer cents. */
export function formatMoney(cents: number, currency = "SGD"): string {
  const amount = (cents / 100).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "SGD" ? `S$${amount}` : `${currency} ${amount}`;
}

/** Parse "1,250.50" into cents; null when not a positive amount. */
export function parseMoney(v: FormDataEntryValue | null): number | null {
  const n = Number(String(v ?? "").replace(/[,\s$S]/g, ""));
  if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return null;
  return Math.round(n * 100);
}

/** Class ids where the user is an active member in this role. */
export async function memberClassIds(userId: number, role: "student" | "teacher"): Promise<number[]> {
  const rows = await db
    .select({ classId: classMembers.classId })
    .from(classMembers)
    .where(and(eq(classMembers.userId, userId), eq(classMembers.role, role), inArray(classMembers.status, ["enrolled", "completed"])));
  return rows.map((r) => r.classId);
}
