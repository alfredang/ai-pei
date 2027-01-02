import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendance, classMembers, classSessions } from "@/db/schema";
import { formatDate, listMyClasses, requirePortalUser, todaySgt } from "@/lib/lms";

export const metadata = { title: "E-Attendance" };

function shiftDays(d: string, by: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + by);
  return t.toISOString().slice(0, 10);
}

export default async function AttendanceOverviewPage() {
  const user = await requirePortalUser("/lms/attendance");
  if (user.activeRole !== "teacher" && user.activeRole !== "admin" && user.activeRole !== "principal") redirect("/lms");
  const today = todaySgt();
  const myClasses = await listMyClasses(user);
  const byClass = new Map(myClasses.map((c) => [c.id, c]));
  const ids = myClasses.map((c) => c.id);

  const sessions = ids.length
    ? await db
        .select()
        .from(classSessions)
        .where(and(inArray(classSessions.classId, ids), gte(classSessions.sessionDate, shiftDays(today, -14)), lte(classSessions.sessionDate, shiftDays(today, 7))))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
    : [];
  const sessionIds = sessions.map((s) => s.id);
  const [marked, enrolled] = await Promise.all([
    sessionIds.length
      ? db
          .select({ sessionId: attendance.sessionId, n: sql<number>`count(*)::int`, present: sql<number>`count(*) filter (where ${attendance.status} in ('present','late'))::int` })
          .from(attendance)
          .innerJoin(classSessions, eq(classSessions.id, attendance.sessionId))
          // Marks of enrolled students only: walk-ins are not counted against the class size.
          .innerJoin(classMembers, and(eq(classMembers.classId, classSessions.classId), eq(classMembers.userId, attendance.userId), eq(classMembers.role, "student"), inArray(classMembers.status, ["enrolled", "completed"])))
          .where(inArray(attendance.sessionId, sessionIds))
          .groupBy(attendance.sessionId)
      : [],
    ids.length
      ? db
          .select({ classId: classMembers.classId, n: sql<number>`count(*)::int` })
          .from(classMembers)
          .where(and(inArray(classMembers.classId, ids), eq(classMembers.role, "student"), inArray(classMembers.status, ["enrolled", "completed"])))
          .groupBy(classMembers.classId)
      : [],
  ]);
  const markedBy = new Map(marked.map((m) => [m.sessionId, m]));
  const enrolledBy = new Map(enrolled.map((e) => [e.classId, e.n]));
  const groups: [string, typeof sessions][] = [
    ["Today", sessions.filter((s) => s.sessionDate === today)],
    ["Past 14 days", sessions.filter((s) => s.sessionDate < today).reverse()],
    ["Next 7 days", sessions.filter((s) => s.sessionDate > today)],
  ];

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="page-title">E-Attendance</h1>
        <p className="text-(--color-muted)">
          Sessions of your classes. Show the class QR code: students sign with a finger to check in, between the start and end of a session. Open a session to mark or correct attendance and sign as the teacher.
        </p>
      </div>
      {groups.map(([label, list]) => (
        <section key={label} className="portal-panel overflow-x-auto">
          <h2 className="px-5 py-3 border-b border-(--color-border) font-display text-lg font-semibold">{label}</h2>
          {list.length === 0 ? (
            <p className="p-5 text-(--color-muted)">No sessions.</p>
          ) : (
            <table className="portal-table">
              <thead><tr><th>Date</th><th>Time (SGT)</th><th>Class</th><th>Marked</th><th>Attended</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {list.map((s) => {
                  const c = byClass.get(s.classId);
                  const m = markedBy.get(s.id);
                  const total = enrolledBy.get(s.classId) ?? 0;
                  const done = (m?.n ?? 0) >= total && total > 0;
                  return (
                    <tr key={s.id}>
                      <td className="whitespace-nowrap">{formatDate(s.sessionDate)}</td>
                      <td className="whitespace-nowrap">{s.startTime ? `${s.startTime}–${s.endTime ?? ""}` : ""}</td>
                      <td className="max-w-[22rem] truncate">
                        <span className="font-mono text-sm">{c?.runCode}</span> {c?.title ?? c?.courseTitle}
                        {s.title && <div className="text-xs text-(--color-muted) truncate">{s.title}</div>}
                      </td>
                      <td>
                        <span className={`status-text ${done ? "status-ok" : s.sessionDate <= today ? "status-warn" : "status-muted"}`}>
                          {m?.n ?? 0} of {total}
                        </span>
                      </td>
                      <td>{m ? m.present : 0}</td>
                      <td className="text-right">
                        <div className="inline-flex gap-2">
                          {s.sessionDate === today && (
                            <Link href={`/lms/classes/${s.classId}/qr`} className="portal-btn-ghost">QR</Link>
                          )}
                          <Link href={`/lms/classes/${s.classId}?tab=attendance&session=${s.id}`} className="portal-btn-sm">
                            {s.sessionDate > today ? "Open" : "Mark"}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}
