import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessorSignatures, classFeedback, examSubmissions, exams } from "@/db/schema";
import { classRoster } from "@/lib/lms";
import { examKindLabel } from "@/lib/exam-kinds";
import { ExamResult } from "@/components/portal/StatusText";
import { AssessorSignBox, AutoRefresh } from "@/components/portal/AssessorSignBox";

/** Ticked by the record itself (a submitted paper or feedback form), never by hand. */
function AutoTick({ on, label }: { on: boolean; label: string }) {
  return <input type="checkbox" checked={on} readOnly tabIndex={-1} aria-label={label} title={label} className="pointer-events-none h-5 w-5 accent-(--ui-ok)" />;
}

/**
 * The teacher's Grading Roster, as in ai-lms-tms: for each student, which exams
 * and feedback are submitted, the assessor's sign-off and the result.
 */
export async function GradingRoster({ classId, courseId, userId, base, moduleId, sign }: { classId: number; courseId: number; userId: number; base: string; moduleId: number | null; sign: (f: FormData) => Promise<void> }) {
  const [published, subs, roster, feedback, [saved]] = await Promise.all([
    db.select().from(exams).where(and(eq(exams.courseId, courseId), eq(exams.status, "published"))).orderBy(asc(exams.id)),
    db.select().from(examSubmissions).where(eq(examSubmissions.classId, classId)),
    classRoster(classId),
    db.select({ userId: classFeedback.userId, moduleId: classFeedback.moduleId }).from(classFeedback).where(eq(classFeedback.classId, classId)),
    db.select({ userId: assessorSignatures.userId }).from(assessorSignatures).where(eq(assessorSignatures.userId, userId)).limit(1),
  ]);
  const list = published.filter((e) => !moduleId || e.moduleId === moduleId);
  const ids = new Set(list.map((e) => e.id));
  // The module's own feedback form, or the whole-course one.
  const gaveFeedback = new Set(feedback.filter((f) => !moduleId || f.moduleId === moduleId || f.moduleId === 0).map((f) => f.userId));
  const rows = roster
    .filter((r) => r.role === "student" && (r.status === "enrolled" || r.status === "completed"))
    .map((r) => {
      const mine = subs.filter((s) => s.userId === r.userId && ids.has(s.examId));
      const result = mine.some((s) => s.result === "NYC") ? "NYC" : list.length && mine.length === list.length && mine.every((s) => s.result === "C") ? "C" : null;
      return { ...r, mine, result, signed: mine.length > 0 && mine.every((s) => s.assessorSignature), feedback: gaveFeedback.has(r.userId) };
    });
  const n = rows.length;
  const counts = [
    ...list.map((e) => [e.title, rows.filter((r) => r.mine.some((s) => s.examId === e.id)).length] as const),
    ["Feedback", rows.filter((r) => r.feedback).length] as const,
    ["Assessor Sign", rows.filter((r) => r.signed).length] as const,
    ["Competent", rows.filter((r) => r.result === "C").length] as const,
  ];

  return (
    <section className="portal-panel overflow-hidden">
      <AutoRefresh />
      <div className="p-5 grid gap-3">
        <h2 className="font-display text-lg font-semibold">Student Grading Roster</h2>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          {counts.map(([label, done], i) => (
            <span key={i} className="rounded-full border border-(--color-border) px-3 py-1">{label} {done}/{n}</span>
          ))}
        </div>
        <p className="text-sm text-(--color-muted)">
          The exam and feedback boxes tick themselves when the student submits. Tick Assessor Sign to put your signature on the student&apos;s submitted exams.
          {list.length === 0 && ` No published exams for this ${moduleId ? "module" : "course"} yet.`}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="portal-table">
          <thead>
            <tr>
              <th>Student</th>
              {list.map((e) => (
                <th key={e.id} className="text-center">
                  {examKindLabel(e.kind)}
                  <span className="block text-xs font-normal normal-case text-(--color-muted)">{e.title}</span>
                </th>
              ))}
              <th className="text-center">Feedback</th>
              <th className="text-center">Assessor Sign</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId}>
                <td>
                  <span className="block font-semibold">{r.name}</span>
                  <span className="block text-sm text-(--color-muted)">{r.email}</span>
                </td>
                {list.map((e) => {
                  const s = r.mine.find((x) => x.examId === e.id);
                  return (
                    <td key={e.id} className="text-center">
                      <div className="grid justify-items-center gap-1">
                        <AutoTick on={!!s} label={`${e.title}: ${s ? "submitted" : "not submitted"}`} />
                        {s && <Link href={`${base}/exams/${e.id}?sub=${s.id}`} className="portal-link text-xs">{s.result ? "View" : "Grade"}</Link>}
                      </div>
                    </td>
                  );
                })}
                <td className="text-center"><AutoTick on={r.feedback} label={r.feedback ? "Feedback submitted" : "No feedback yet"} /></td>
                <td className="text-center">
                  <AssessorSignBox userId={r.userId} student={r.name} signed={r.signed} disabled={r.mine.length === 0} hasSignature={!!saved} sign={sign} />
                </td>
                <td>{r.mine.length ? <ExamResult result={r.result} /> : <span className="status-text status-muted">Not submitted</span>}</td>
              </tr>
            ))}
            {n === 0 && <tr><td colSpan={list.length + 4} className="text-(--color-muted)">No students are enrolled in this class yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
