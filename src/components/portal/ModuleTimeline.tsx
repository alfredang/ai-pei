import Link from "next/link";
import { formatDate } from "@/lib/lms";
import type { ClassProgress, ModuleProgress } from "@/lib/progress";

const STATE_LABEL: Record<ModuleProgress["state"], string> = { done: "Completed", current: "In progress", upcoming: "Upcoming" };
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-SG", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * A course's modules over time: a bar per module across the class dates with a
 * "today" marker, then each module with its dates, sessions, exams and
 * certificate. `student` adds the student's own attendance and certificates.
 */
export function ModuleTimeline({
  title,
  href,
  progress: p,
  student,
  today,
}: {
  title: string;
  href?: string;
  progress: ClassProgress;
  student: boolean;
  today: string;
}) {
  const span = p.start && p.end ? Math.max(1, days(p.start, p.end)) : 0;
  const pos = (d: string) => (span ? Math.min(100, Math.max(0, (days(p.start!, d) / span) * 100)) : 0);
  const dated = p.modules.filter((m) => m.start && m.end);
  const doneCount = p.modules.filter((m) => m.state === "done").length;

  return (
    <section className="portal-panel p-5" aria-label={`Module progress: ${title}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">
          {href ? <Link href={href} className="hover:text-(--color-cyan)">{title}</Link> : title}
        </h2>
        <p className="text-sm text-(--color-muted)">
          {p.totalSessions === 0
            ? "The timetable is not set yet."
            : `${doneCount} of ${p.modules.length} modules completed · ${p.heldSessions} of ${p.totalSessions} sessions · ${p.percent}%`}
        </p>
      </div>

      {p.totalSessions > 0 && (
        <div className="progress-track mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent} aria-label="Course progress">
          <span style={{ width: `${p.percent}%` }} />
        </div>
      )}

      {/* Timeline bars (tablet and up) */}
      {span > 0 && dated.length > 0 && (
        <div className="hidden md:block mt-5" aria-hidden>
          <div className="module-gantt">
            {dated.map((m) => (
              <div key={m.id} className="module-gantt-row">
                <span className="module-gantt-label">M{m.no}</span>
                <div className="module-gantt-track">
                  <span
                    className="module-gantt-bar"
                    data-state={m.state}
                    style={{ left: `${pos(m.start!)}%`, width: `${Math.max(1.5, pos(m.end!) - pos(m.start!))}%` }}
                    title={`${m.title}: ${short(m.start!)} to ${short(m.end!)}`}
                  />
                  {today >= p.start! && today <= p.end! && <span className="module-gantt-today" style={{ left: `${pos(today)}%` }} />}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-(--color-muted) mt-1 pl-10">
            <span>{formatDate(p.start)}</span>
            {today >= p.start! && today <= p.end! && <span className="text-(--color-cyan) font-semibold">Today</span>}
            <span>{formatDate(p.end)}</span>
          </div>
        </div>
      )}

      <ol className="module-steps mt-5">
        {p.modules.map((m) => (
          <li key={m.id} data-state={m.state}>
            <span className="module-step-dot" aria-hidden>{m.state === "done" ? "✓" : m.no}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="font-semibold">{m.title}</span>
                <span className={`status-text ${m.state === "done" ? "status-ok" : m.state === "current" ? "status-info" : "status-muted"}`}>{STATE_LABEL[m.state]}</span>
              </div>
              <div className="text-sm text-(--color-muted)">
                {m.total === 0
                  ? "No sessions scheduled yet"
                  : `${short(m.start!)} to ${formatDate(m.end)} · ${m.held} of ${m.total} sessions held${student ? ` · you attended ${m.attended}` : ""}`}
              </div>
              {m.exams.length > 0 && (
                <div className="text-sm">
                  {m.exams.map((e) => (
                    <span key={e.id} className="mr-3">
                      Exam: {e.title}
                      {student && (
                        <span className={`ml-1 status-text ${e.result === "C" ? "status-ok" : e.result === "NYC" ? "status-warn" : "status-muted"}`}>
                          {e.result === "C" ? "Competent" : e.result === "NYC" ? "Not yet competent" : "Not graded yet"}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {student && m.certificateId && (
                <Link href={`/lms/certificates/${m.certificateId}`} className="portal-link text-sm">View module certificate</Link>
              )}
            </div>
          </li>
        ))}
      </ol>
      {student && p.finalCertificateId && (
        <p className="mt-4">
          <Link href={`/lms/certificates/${p.finalCertificateId}`} className="portal-btn-sm">View your final certificate</Link>
        </p>
      )}
    </section>
  );
}
