/**
 * LMS access and queries for the /lms portal.
 *
 * Class membership is decided here only:
 * - a student sees a class when enrolled (or completed) in it;
 * - a teacher sees a class once an admin has approved them (status enrolled);
 * - an admin sees every class, with the teacher's tools.
 */
import { redirect } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, courses, users } from "@/db/schema";
import { getCurrentUser, type CurrentUser } from "@/lib/session";
import { canUsePortal } from "@/lib/roles";

export type ClassView = "student" | "teacher" | "admin";

export const CLASS_STATUSES = ["scheduled", "ongoing", "completed", "cancelled"] as const;
export const MEMBER_STATUSES = ["enrolled", "pending", "withdrawn", "completed"] as const;
export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;

/** The signed-in portal user, or a redirect to the LMS sign-in. */
export async function requirePortalUser(next = "/lms"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/learnerlogin?next=${encodeURIComponent(next)}`);
  if (!canUsePortal(user.roles)) redirect("/learnerlogin?error=not-authorized");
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
      status: classes.status,
      courseTitle: courses.title,
      courseSlug: courses.slug,
    })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId));

  if (view === "admin" && user.roles.includes("admin")) {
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
  if (isTeacher) view = "teacher";
  else if (user.roles.includes("admin")) view = "admin";
  else if (isStudent) view = "student";
  if (!view) return null;
  return { ...row, view };
}

export function canTeach(view: ClassView): boolean {
  return view === "teacher" || view === "admin";
}

/** Everyone in a class with their membership, for rosters. */
export async function classRoster(classId: number) {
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
    .where(eq(classMembers.classId, classId))
    .orderBy(asc(classMembers.role), asc(users.name));
}

/** "C" + 6 digits, unique. */
export async function nextRunCode(): Promise<string> {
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
