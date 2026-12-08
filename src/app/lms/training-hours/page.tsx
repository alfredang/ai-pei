import Link from "next/link";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { attendanceSignatures, classSessions, classes, courses } from "@/db/schema";
import { formatDate, memberClassIds, requirePortalUser, todaySgt } from "@/lib/lms";
import { toMinutes } from "@/lib/attendance";

export const metadata = { title: "Training Hours" };

const hours = (min: number) => `${(min / 60).toFixed(1)} h`;

/**
 * Hours a teacher has taught: every session held so far in the classes they
 * teach, from its start and end time. A session counts as clocked once the
 * teacher has signed it on the attendance page.
 */
export default async function TrainingHoursPage() {
  const user = await requirePortalUser("/lms/training-hours");
  const classIds = await memberClassIds(user.id, "teacher");
  const today = todaySgt();
  const rows = classIds.length
    ? await db
        .select({ s: classSessions, runCode: classes.runCode, classTitle: classes.title, courseTitle: courses.title })
        .from(classSessions)
        .innerJoin(classes, eq(classes.id, classSessions.classId))
        .innerJoin(courses, eq(courses.id, classes.courseId))
        .where(and(inArray(classSessions.classId, classIds), lte(classSessions.sessionDate, today)))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
    : [];
  const signed = rows.length
    ? new Set(
        (
          await db
            .select({ sessionId: attendanceSignatures.sessionId })
            .from(attendanceSignatures)
            .where(
              and(
                eq(attendanceSignatures.userId, user.id),
                eq(attendanceSignatures.signerRole, "teacher"),
                inArray(attendanceSignatures.sessionId, rows.map((r) => r.s.id)),
              ),
            )
        ).map((r) => r.sessionId),
      )
    : new Set<number>();
  const list = rows
    .map((r) => ({
      ...r,
      minutes: r.s.startTime && r.s.endTime ? Math.max(0, toMinutes(r.s.endTime) - toMinutes(r.s.startTime)) : 0,
      clocked: signed.has(r.s.id),
    }))
    .reverse();
  const total = list.reduce((n, r) => n + r.minutes, 0);
  const clocked = list.filter((r) => r.clocked).reduce((n, r) => n + r.minutes, 0);
  const byMonth = new Map<string, { all: number; clocked: number; sessions: number }>();
  for (const r of list) {
    const k = r.s.sessionDate.slice(0, 7);
    const m = byMonth.get(k) ?? { all: 0, clocked: 0, sessions: 0 };
    byMonth.set(k, { all: m.all + r.minutes, clocked: m.clocked + (r.clocked ? r.minutes : 0), sessions: m.sessions + 1 });
  }
  const monthName = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-SG", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Training Hours</h1>
        <p className="text-(--color-muted)">
          Sessions held in the classes you teach. A session is clocked once you sign it as trainer on the class attendance page.
        </p>
      </div>
      <section className="portal-panel p-5 flex flex-wrap gap-8">
        <div>
          <div className="text-sm text-(--color-muted)">Hours clocked (signed)</div>
          <div className="font-display text-2xl font-bold">{hours(clocked)}</div>
        </div>
        <div>
          <div className="text-sm text-(--color-muted)">Hours taught, not signed yet</div>
          <div className="font-display text-2xl font-bold">{hours(total - clocked)}</div>
        </div>
        <div>
          <div className="text-sm text-(--color-muted)">Sessions held</div>
          <div className="font-display text-2xl font-bold">{list.length}</div>
        </div>
      </section>

      {byMonth.size > 0 && (
        <section className="portal-panel overflow-x-auto">
          <table className="portal-table">
            <thead><tr><th>Month</th><th>Sessions</th><th>Hours clocked</th><th>Hours taught</th></tr></thead>
            <tbody>
              {[...byMonth].map(([k, m]) => (
                <tr key={k}><td className="font-semibold">{monthName(k)}</td><td>{m.sessions}</td><td>{hours(m.clocked)}</td><td>{hours(m.all)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No sessions held yet.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Date</th><th>Time (SGT)</th><th>Class</th><th>Session</th><th>Hours</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.s.id}>
                  <td>{formatDate(r.s.sessionDate)}</td>
                  <td>{r.s.startTime ? `${r.s.startTime}–${r.s.endTime ?? ""}` : ""}</td>
                  <td className="max-w-[18rem] truncate"><span className="font-mono">{r.runCode}</span> {r.classTitle ?? r.courseTitle}</td>
                  <td className="max-w-[18rem] truncate">{r.s.title ?? ""}</td>
                  <td>{hours(r.minutes)}</td>
                  <td><span className={`status-text ${r.clocked ? "status-ok" : "status-warn"}`}>{r.clocked ? "● Clocked" : "◐ Not signed"}</span></td>
                  <td className="text-right">
                    {!r.clocked && <Link href={`/lms/classes/${r.s.classId}?tab=attendance&session=${r.s.id}`} className="portal-btn-sm">Sign</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
