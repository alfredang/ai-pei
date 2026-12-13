import Link from "next/link";
import { and, asc, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, classSessions, courses, studentContracts, users } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { formatDate, dateRange, todaySgt } from "@/lib/lms";
import { classProgress } from "@/lib/progress";
import { APP_REVIEW_COURSE_SLUG } from "@/lib/review-login";
import { ClassStatus, MemberStatus } from "@/components/portal/StatusText";

export const metadata = { title: "Class Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthBounds(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { y, mo, days, first: `${y}-${pad(mo)}-01`, last: `${y}-${pad(mo)}-${pad(days)}` };
}

function shiftMonth(m: string, by: number): string {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const trainingMode = (mode: string) => (mode === "online" ? "Virtual" : "In person");

/**
 * Every class's sessions on one month grid (Admin, Principal). A session opens
 * its class's details below the heading: the session, the live class link, the
 * assigned teachers and the registered students.
 */
export default async function AdminCalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; class?: string; session?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const sp = await searchParams;
  const today = todaySgt();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const { y, mo, days, first, last } = monthBounds(month);

  // The app-store review demo is not a real class.
  const allClasses = await db
    .select({ c: classes, courseTitle: courses.title })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(ne(courses.slug, APP_REVIEW_COURSE_SLUG));
  const byClass = new Map(allClasses.map((r) => [r.c.id, r]));
  const sessions = allClasses.length
    ? await db
        .select()
        .from(classSessions)
        .where(and(inArray(classSessions.classId, [...byClass.keys()]), gte(classSessions.sessionDate, first), lte(classSessions.sessionDate, last)))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
    : [];
  const monthClassIds = [...new Set(sessions.map((s) => s.classId))];
  const progress = new Map(
    await Promise.all(monthClassIds.map(async (id) => [id, await classProgress(id, byClass.get(id)!.c.courseId, null)] as const)),
  );
  const moduleNo = (s: { id: number; classId: number }) => progress.get(s.classId)?.moduleOfSession.get(s.id) ?? 0;
  const byDay = new Map<string, typeof sessions>();
  for (const s of sessions) byDay.set(s.sessionDate, [...(byDay.get(s.sessionDate) ?? []), s]);

  // The chosen class (from a session link), with its members.
  const chosenId = Number(sp.class);
  const chosen = byClass.get(chosenId) ?? null;
  const [chosenSession] = chosen && /^\d+$/.test(sp.session ?? "")
    ? await db.select().from(classSessions).where(and(eq(classSessions.id, Number(sp.session)), eq(classSessions.classId, chosenId)))
    : [];
  const members = chosen
    ? await db
        .select({
          userId: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          jobTitle: users.jobTitle,
          role: classMembers.role,
          status: classMembers.status,
        })
        .from(classMembers)
        .innerJoin(users, eq(users.id, classMembers.userId))
        .where(eq(classMembers.classId, chosenId))
        .orderBy(asc(users.name))
    : [];
  const contracts = chosen
    ? new Map(
        (await db.select({ userId: studentContracts.userId, status: studentContracts.status }).from(studentContracts).where(eq(studentContracts.classId, chosenId))).map(
          (x) => [x.userId, x.status],
        ),
      )
    : new Map<number, string>();
  const teachers = members.filter((m) => m.role === "teacher" && m.status === "enrolled");
  const students = members.filter((m) => m.role === "student" && m.status !== "withdrawn");
  const classDays = chosen
    ? (await db.select({ d: classSessions.sessionDate }).from(classSessions).where(eq(classSessions.classId, chosenId)).orderBy(asc(classSessions.sessionDate))).map((r) => r.d)
    : [];

  // Monday-first grid: blanks before the 1st.
  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  const title = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-SG", { month: "long", year: "numeric", timeZone: "UTC" });
  const sessionHref = (s: { id: number; classId: number }) => `/admin/calendar?m=${month}&class=${s.classId}&session=${s.id}#class-details`;
  const classTitle = (id: number) => byClass.get(id)?.c.title ?? byClass.get(id)?.courseTitle ?? "";

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Class Calendar</h1>
          <p className="text-(--color-muted)">Every class session, in Singapore time (SGT). Open a session to see its class, teachers and students.</p>
        </div>
        <nav className="flex items-center gap-2" aria-label="Month">
          <Link href={`/admin/calendar?m=${shiftMonth(month, -1)}`} className="admin-btn-ghost" aria-label="Previous month">‹</Link>
          <span className="font-display font-semibold min-w-[10rem] text-center">{title}</span>
          <Link href={`/admin/calendar?m=${shiftMonth(month, 1)}`} className="admin-btn-ghost" aria-label="Next month">›</Link>
          {month !== today.slice(0, 7) && <Link href="/admin/calendar" className="admin-btn">Today</Link>}
        </nav>
      </div>

      {chosen && (
        <section id="class-details" className="portal-panel overflow-hidden scroll-mt-4" aria-label="Class details">
          <div className="p-5 flex flex-wrap items-start justify-between gap-3 border-b border-(--color-border)">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold">{chosen.c.title ?? chosen.courseTitle}</h2>
              <p className="mt-1 text-sm text-(--color-muted) meta-line">
                <span className="font-mono">{chosen.c.runCode}</span>
                <ClassStatus status={chosen.c.status} />
                <span>{trainingMode(chosen.c.mode)}</span>
                {classDays.length > 0 && <span>{classDays.length} sessions, {dateRange(classDays[0], classDays[classDays.length - 1])}</span>}
              </p>
              {chosenSession && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold">{formatDate(chosenSession.sessionDate)}{chosenSession.startTime ? `, ${chosenSession.startTime}–${chosenSession.endTime ?? ""} SGT` : ""}</span>
                  {chosenSession.title ? ` · ${chosenSession.title}` : ""}
                </p>
              )}
              <p className="mt-1 text-sm">
                Virtual class link:{" "}
                {chosen.c.meetingUrl ? (
                  <a href={chosen.c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-link break-all">{chosen.c.meetingUrl}</a>
                ) : (
                  <span className="text-(--color-muted)">not set</span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/admin/classes/${chosen.c.id}`} className="admin-btn">Manage class</Link>
              <Link href={`/admin/calendar?m=${month}`} className="admin-btn-ghost">Close</Link>
            </div>
          </div>

          <div className="px-5 pt-4 pb-1"><h3 className="font-semibold">Teachers ({teachers.length})</h3></div>
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Name</th><th>Job title</th><th>Email</th><th>Phone</th></tr></thead>
              <tbody>
                {teachers.length === 0 ? (
                  <tr><td colSpan={4} className="text-(--color-muted)">No teacher assigned yet.</td></tr>
                ) : teachers.map((t) => (
                  <tr key={t.userId}>
                    <td className="font-semibold">{t.name}</td>
                    <td>{t.jobTitle ?? "—"}</td>
                    <td><a href={`mailto:${t.email}`} className="hover:text-(--color-cyan)">{t.email}</a></td>
                    <td>{t.phone ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 pt-5 pb-1"><h3 className="font-semibold">Registered students ({students.length})</h3></div>
          <div className="overflow-x-auto pb-2">
            <table className="admin-table">
              <thead><tr><th>Name</th><th>Status</th><th>Contract</th><th>Email</th><th>Phone</th></tr></thead>
              <tbody>
                {students.length === 0 ? (
                  <tr><td colSpan={5} className="text-(--color-muted)">No students registered yet.</td></tr>
                ) : students.map((s) => (
                  <tr key={s.userId}>
                    <td className="font-semibold">{s.name}</td>
                    <td><MemberStatus status={s.status} /></td>
                    <td className="capitalize">{contracts.get(s.userId) ?? "none"}</td>
                    <td><a href={`mailto:${s.email}`} className="hover:text-(--color-cyan)">{s.email}</a></td>
                    <td>{s.phone ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Month grid (tablet and up) */}
      <div className="portal-panel overflow-hidden hidden md:block">
        <div className="grid grid-cols-7 border-b border-(--color-border) text-xs font-semibold text-(--color-muted)">
          {WEEKDAYS.map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => (
            <div key={i} className={`min-h-[6.5rem] border-b border-r border-(--color-border) p-1.5 ${day ? "" : "bg-(--color-bg)"}`}>
              {day && (
                <>
                  <div className={`text-xs font-semibold ${day === today ? "text-(--color-cyan)" : "text-(--color-muted)"}`}>
                    {Number(day.slice(8))}{day === today ? " · Today" : ""}
                  </div>
                  <ul className="mt-1 grid gap-1">
                    {(byDay.get(day) ?? []).map((s) => (
                      <li key={s.id}>
                        <Link
                          href={sessionHref(s)}
                          className={`block rounded px-1.5 py-1 text-xs leading-snug hover:bg-(--color-cyan)/20 ${chosenSession?.id === s.id ? "bg-(--color-cyan)/25" : "bg-(--color-cyan)/10"}`}
                          title={`${byClass.get(s.classId)?.c.runCode ?? ""} · ${classTitle(s.classId)}`}
                        >
                          {moduleNo(s) > 0 && <span className="module-tag mr-1" data-m={((moduleNo(s) - 1) % 5) + 1}>M{moduleNo(s)}</span>}
                          <span className="font-semibold">{s.startTime ?? ""}</span> <span className="line-clamp-2">{s.title ?? classTitle(s.classId)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Agenda (phones) */}
      <section className="portal-panel overflow-hidden md:hidden">
        {sessions.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No sessions this month.</p>
        ) : (
          <ul className="divide-y divide-(--color-border)">
            {sessions.map((s) => (
              <li key={s.id} className="p-4">
                <div className="font-semibold">{formatDate(s.sessionDate)}{s.startTime ? `, ${s.startTime}–${s.endTime ?? ""} SGT` : ""}</div>
                <Link href={sessionHref(s)} className="portal-link">{classTitle(s.classId)}</Link>
                {s.title && (
                  <div className="text-sm text-(--color-muted)">
                    {moduleNo(s) > 0 && <span className="module-tag mr-1" data-m={((moduleNo(s) - 1) % 5) + 1}>M{moduleNo(s)}</span>}
                    {s.title}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {sessions.length === 0 && <p className="hidden md:block text-(--color-muted)">No sessions this month.</p>}
    </div>
  );
}
