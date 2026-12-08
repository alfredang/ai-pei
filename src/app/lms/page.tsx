import Link from "next/link";
import { and, asc, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classSessions } from "@/db/schema";
import { dateRange, formatDate, listMyClasses, requirePortalUser, todaySgt } from "@/lib/lms";
import { ROLE_LABELS } from "@/lib/roles";
import { ClassStatus } from "@/components/portal/StatusText";
import { ProcessSteps } from "@/components/portal/ProcessSteps";
import { studentEnrolmentSteps } from "@/lib/enrolment-steps";

export default async function MyClassesPage() {
  const user = await requirePortalUser("/lms");
  const list = await listMyClasses(user);
  const current = list.filter((c) => c.status === "scheduled" || c.status === "ongoing");
  const past = list.filter((c) => c.status === "completed" || c.status === "cancelled");

  const [nextSession] = current.length
    ? await db
        .select()
        .from(classSessions)
        .where(and(inArray(classSessions.classId, current.map((c) => c.id)), gte(classSessions.sessionDate, todaySgt())))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
        .limit(1)
    : [];
  const nextClass = nextSession ? current.find((c) => c.id === nextSession.classId) : null;
  const viewLabel = user.activeRole ? ROLE_LABELS[user.activeRole] : "";
  const enrolment = user.activeRole === "student" ? await studentEnrolmentSteps(Number(user.id)) : null;
  const firstName = user.name.split(/\s+/)[0];

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(20rem,26rem)] items-stretch">
        <div className="portal-panel p-5 flex flex-col justify-center">
          <h1 className="font-display text-[clamp(1.5rem,2.4vw,2rem)] font-bold">Welcome back, {firstName}</h1>
          <p className="mt-2 text-(--color-muted)">
            {list.length === 0
              ? "You have no classes yet. If you have a Course Run ID, register for the class on the LMS login page."
              : `${current.length} current ${current.length === 1 ? "class" : "classes"} as ${viewLabel}. All classes are live online, in Singapore time (SGT).`}
          </p>
        </div>
        <div data-theme="dark" className="portal-panel p-5 bg-(--color-bg-elevated) relative overflow-hidden">
          <div className="portal-login-glow" aria-hidden />
          <div className="relative">
            <div className="text-sm text-(--color-muted)">Next live session</div>
            {nextSession && nextClass ? (
              <>
                <div className="mt-1 font-display text-xl font-bold">
                  {formatDate(nextSession.sessionDate)}
                  {nextSession.startTime ? `, ${nextSession.startTime}–${nextSession.endTime ?? ""} SGT` : ""}
                </div>
                <div className="mt-1 truncate">{nextClass.title ?? nextClass.courseTitle}</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {nextClass.meetingUrl && (
                    <a href={nextClass.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-4">
                      Join live class
                    </a>
                  )}
                  <Link href={`/lms/classes/${nextClass.id}`} className="portal-btn-ghost">Open class</Link>
                </div>
              </>
            ) : (
              <div className="mt-1 text-(--color-muted)">No upcoming sessions are scheduled.</div>
            )}
          </div>
        </div>
      </div>

      {enrolment && (
        <section className="portal-panel p-5" aria-labelledby="enrolment-steps">
          <h2 id="enrolment-steps" className="font-display text-lg font-semibold">Your enrolment</h2>
          <p className="mt-1 mb-4 text-sm text-(--color-muted)">{enrolment.course}</p>
          <ProcessSteps label="Your enrolment steps" steps={enrolment.steps} />
        </section>
      )}

      <ClassTable title="Current classes" rows={current} empty="No current classes." />
      {past.length > 0 && <ClassTable title="Past classes" rows={past} empty="" />}
    </div>
  );
}

type Row = Awaited<ReturnType<typeof listMyClasses>>[number];

function ClassTable({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section className="portal-panel overflow-hidden lms-card-row">
      <div className="px-5 py-3 border-b border-(--color-border) flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <span className="text-sm text-(--color-muted)">{rows.length} {rows.length === 1 ? "class" : "classes"}</span>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-(--color-muted)">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Status</th>
                <th>Course Run ID</th>
                <th>Dates</th>
                <th>Schedule</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="max-w-[28rem] truncate">
                    <Link href={`/lms/classes/${c.id}`} className="font-semibold hover:text-(--color-cyan)">
                      {c.title ?? c.courseTitle}
                    </Link>
                  </td>
                  <td><ClassStatus status={c.status} /></td>
                  <td className="font-mono">{c.runCode}</td>
                  <td>{dateRange(c.startDate, c.endDate) || "To be confirmed"}</td>
                  <td className="max-w-[16rem] truncate">{c.schedule ?? ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      {c.meetingUrl && (c.status === "ongoing" || c.status === "scheduled") && (
                        <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Join</a>
                      )}
                      <Link href={`/lms/classes/${c.id}`} className="portal-btn-sm">Open class</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
