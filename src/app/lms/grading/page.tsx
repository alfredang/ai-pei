import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { courseModules, examSubmissions, exams, users } from "@/db/schema";
import { listMyClasses, requirePortalUser } from "@/lib/lms";
import { ExamResult } from "@/components/portal/StatusText";

export const metadata = { title: "Exam Grading" };

export default async function GradingPage() {
  const user = await requirePortalUser("/lms/grading");
  if (user.activeRole !== "teacher" && user.activeRole !== "admin" && user.activeRole !== "principal") redirect("/lms");
  const myClasses = await listMyClasses(user);
  const byClass = new Map(myClasses.map((c) => [c.id, c]));
  const ids = myClasses.map((c) => c.id);

  const select = {
    id: examSubmissions.id,
    classId: examSubmissions.classId,
    examId: examSubmissions.examId,
    result: examSubmissions.result,
    submittedAt: examSubmissions.submittedAt,
    gradedAt: examSubmissions.gradedAt,
    student: users.name,
    exam: exams.title,
    module: courseModules.title, // the module the exam belongs to; null = whole course
  };
  const [pending, recent] = ids.length
    ? await Promise.all([
        db
          .select(select)
          .from(examSubmissions)
          .innerJoin(users, eq(users.id, examSubmissions.userId))
          .innerJoin(exams, eq(exams.id, examSubmissions.examId))
          .leftJoin(courseModules, eq(courseModules.id, exams.moduleId))
          .where(and(inArray(examSubmissions.classId, ids), isNull(examSubmissions.result)))
          .orderBy(asc(examSubmissions.submittedAt)),
        db
          .select(select)
          .from(examSubmissions)
          .innerJoin(users, eq(users.id, examSubmissions.userId))
          .innerJoin(exams, eq(exams.id, examSubmissions.examId))
          .leftJoin(courseModules, eq(courseModules.id, exams.moduleId))
          .where(and(inArray(examSubmissions.classId, ids), isNotNull(examSubmissions.result)))
          .orderBy(desc(examSubmissions.gradedAt))
          .limit(20),
      ])
    : [[], []];

  const fmt = (d: Date | null) =>
    d ? d.toLocaleString("en-SG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" }) : "";

  const table = (rows: typeof pending, graded: boolean) => (
    <table className="portal-table">
      <thead>
        <tr><th>Student</th><th>Exam</th><th>Class</th><th>{graded ? "Graded" : "Submitted"}</th>{graded && <th>Result</th>}<th className="text-right">Action</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const c = byClass.get(r.classId);
          return (
            <tr key={r.id}>
              <td className="font-semibold">{r.student}</td>
              <td className="max-w-[20rem] truncate">{r.exam}</td>
              <td className="max-w-[18rem]">
                <div className="font-mono text-sm">{c?.runCode}</div>
                <div className="text-xs text-(--color-muted) truncate">{r.module ?? "Whole course"}</div>
              </td>
              <td className="whitespace-nowrap">{fmt(graded ? r.gradedAt : r.submittedAt)}</td>
              {graded && <td><ExamResult result={r.result} /></td>}
              <td className="text-right">
                <Link href={`/lms/classes/${r.classId}/exams/${r.examId}?sub=${r.id}`} className={graded ? "portal-btn-ghost" : "portal-btn-sm"}>
                  {graded ? "Review" : "Grade"}
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Exam Grading</h1>
        <p className="text-(--color-muted)">Multiple-choice answers are marked automatically; grade each submission Competent (C) or Not Yet Competent (NYC).</p>
      </div>
      <section className="portal-panel overflow-x-auto">
        <h2 className="px-5 py-3 border-b border-(--color-border) font-display text-lg font-semibold">Awaiting a grade ({pending.length})</h2>
        {pending.length === 0 ? <p className="p-5 text-(--color-muted)">Nothing to grade. Well done.</p> : table(pending, false)}
      </section>
      {recent.length > 0 && (
        <section className="portal-panel overflow-x-auto">
          <h2 className="px-5 py-3 border-b border-(--color-border) font-display text-lg font-semibold">Recently graded</h2>
          {table(recent, true)}
        </section>
      )}
    </div>
  );
}
