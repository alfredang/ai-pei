import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { courses, examQuestions, exams } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { EXAM_KINDS, examKindLabel, readExamKind } from "@/lib/exam-kinds";

export const dynamic = "force-dynamic";

export default async function ExamsAdminPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  await requireStaff(["developer", "admin"]);
  const sp = await searchParams;
  const courseFilter = Number(sp.course) || null;

  const [list, courseList] = await Promise.all([
    db
      .select({
        e: exams,
        courseTitle: courses.title,
        questions: sql<number>`(select count(*)::int from ${examQuestions} where ${examQuestions.examId} = ${exams.id})`,
        marks: sql<number>`(select coalesce(sum(${examQuestions.marks}),0)::int from ${examQuestions} where ${examQuestions.examId} = ${exams.id})`,
      })
      .from(exams)
      .innerJoin(courses, eq(courses.id, exams.courseId))
      .where(courseFilter ? eq(exams.courseId, courseFilter) : undefined)
      .orderBy(asc(courses.title), desc(exams.updatedAt)),
    db.select({ id: courses.id, title: courses.title }).from(courses).orderBy(asc(courses.sortOrder), asc(courses.title)),
  ]);

  async function createExam(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const courseId = Number(formData.get("courseId"));
    const title = String(formData.get("title") ?? "").trim().slice(0, 500);
    if (!courseId || !title) return;
    const [e] = await db.insert(exams).values({ courseId, title, kind: readExamKind(formData.get("kind")) }).returning();
    revalidatePath("/admin/exams");
    redirect(`/admin/exams/${e.id}`);
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Exams</h1>
          <p className="mt-1 text-sm text-(--color-muted)">
            Write each course’s exam papers here: MCQ, Written Exam, Practical Exam, Case Study or Assignment. Trainers publish a ready exam to their class and grade it C or NYC.
          </p>
        </div>
        <form className="flex gap-2">
          <label htmlFor="course" className="sr-only">Course</label>
          <select id="course" name="course" defaultValue={courseFilter ?? ""} className="admin-input w-72">
            <option value="">All courses</option>
            {courseList.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <button className="admin-btn-ghost">Filter</button>
        </form>
      </div>

      <form action={createExam} className="glass p-5 grid gap-3 md:grid-cols-[1fr_1fr_12rem_auto] items-end">
        <div>
          <label htmlFor="courseId" className="admin-label">Course</label>
          <select id="courseId" name="courseId" required defaultValue={courseFilter ?? undefined} className="admin-input">
            {courseList.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="title" className="admin-label">Exam title</label>
          <input id="title" name="title" required placeholder="e.g. Final written exam" className="admin-input" />
        </div>
        <div>
          <label htmlFor="kind" className="admin-label">Type</label>
          <select id="kind" name="kind" defaultValue="mcq" className="admin-input">
            {EXAM_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </div>
        <button className="admin-btn" disabled={courseList.length === 0}>New exam</button>
      </form>

      <div className="glass rounded-xl overflow-x-auto">
        <table className="admin-table">
          <thead><tr><th>Exam</th><th>Type</th><th>Status</th><th>Course</th><th>Questions</th><th>Marks</th><th>Pass mark</th><th className="text-right">Actions</th></tr></thead>
          <tbody>
            {list.map(({ e, courseTitle, questions, marks }) => (
              <tr key={e.id}>
                <td className="font-semibold max-w-[22rem] truncate">
                  <Link href={`/admin/exams/${e.id}`} className="hover:text-(--color-cyan)">{e.title}</Link>
                </td>
                <td>{examKindLabel(e.kind)}</td>
                <td><span className={`status-text ${e.status === "published" ? "status-ok" : "status-warn"}`}>{e.status === "published" ? "● Published" : "○ Draft"}</span></td>
                <td className="max-w-[20rem] truncate">{courseTitle}</td>
                <td>{questions}</td>
                <td>{marks}</td>
                <td>{e.passMark}%</td>
                <td className="text-right"><Link href={`/admin/exams/${e.id}`} className="admin-btn-ghost">Edit</Link></td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={8} className="text-center text-(--color-muted) py-8">No exams yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
