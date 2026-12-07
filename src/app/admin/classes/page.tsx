import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, courses } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { CLASS_STATUSES, dateRange, nextRunCode } from "@/lib/lms";
import { ClassStatus } from "@/components/portal/StatusText";

export const dynamic = "force-dynamic";

export default async function ClassesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; err?: string }>;
}) {
  await requireStaff(["admin", "principal"]);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = (CLASS_STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "";

  const filters = [];
  if (q) filters.push(or(ilike(classes.runCode, `%${q}%`), ilike(classes.title, `%${q}%`), ilike(courses.title, `%${q}%`)));
  if (status) filters.push(eq(classes.status, status));

  const [list, courseList, counts] = await Promise.all([
    db
      .select({ c: classes, courseTitle: courses.title })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(classes.startDate), desc(classes.id)),
    db.select({ id: courses.id, title: courses.title }).from(courses).orderBy(asc(courses.sortOrder), asc(courses.title)),
    db
      .select({
        classId: classMembers.classId,
        students: sql<number>`count(*) filter (where ${classMembers.role} = 'student' and ${classMembers.status} in ('enrolled','completed'))::int`,
        teachers: sql<number>`count(*) filter (where ${classMembers.role} = 'teacher' and ${classMembers.status} = 'enrolled')::int`,
        pending: sql<number>`count(*) filter (where ${classMembers.status} = 'pending')::int`,
      })
      .from(classMembers)
      .groupBy(classMembers.classId),
  ]);
  const byClass = new Map(counts.map((c) => [c.classId, c]));

  async function createClass(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const courseId = Number(formData.get("courseId"));
    if (!courseId) redirect("/admin/classes?err=course");
    const runCode = String(formData.get("runCode") ?? "").trim().toUpperCase() || (await nextRunCode());
    if (!/^[A-Z0-9-]{3,32}$/.test(runCode)) redirect("/admin/classes?err=code");
    const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(String(formData.get(k) ?? "")) ? String(formData.get(k)) : null);
    let newId: number;
    try {
      const [row] = await db
        .insert(classes)
        .values({
          courseId,
          runCode,
          title: String(formData.get("title") ?? "").trim().slice(0, 500) || null,
          startDate: date("startDate"),
          endDate: date("endDate"),
          schedule: String(formData.get("schedule") ?? "").trim().slice(0, 255) || null,
          mode: formData.get("mode") === "physical" ? "physical" : "online",
        })
        .returning();
      newId = row.id;
    } catch {
      redirect("/admin/classes?err=duplicate");
    }
    revalidatePath("/admin/classes");
    redirect(`/admin/classes/${newId}?saved=1`);
  }

  const errors: Record<string, string> = {
    course: "Choose the course this class runs.",
    code: "A Course Run ID uses 3–32 letters, digits or dashes.",
    duplicate: "That Course Run ID is already used by another class.",
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Classes</h1>
          <p className="mt-1 text-(--color-muted) text-sm">
            Each intake of a course is a class with its own Course Run ID. Students register with that ID on the LMS login page.
          </p>
        </div>
        <form className="flex gap-2" role="search">
          <label htmlFor="q" className="sr-only">Search classes</label>
          <input id="q" name="q" defaultValue={q} placeholder="Search run ID, class or course" className="admin-input w-64" />
          <label htmlFor="status" className="sr-only">Status</label>
          <select id="status" name="status" defaultValue={status} className="admin-input w-40">
            <option value="">All statuses</option>
            {CLASS_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
          </select>
          <button className="admin-btn-ghost">Filter</button>
        </form>
      </div>

      {sp.err && errors[sp.err] && <p role="alert" className="text-red-300">{errors[sp.err]}</p>}

      <details className="glass p-5" open={list.length === 0}>
        <summary className="cursor-pointer font-display text-lg font-semibold">New class</summary>
        {courseList.length === 0 ? (
          <p className="mt-3 text-(--color-muted)">Create a course first (Courses → New Course).</p>
        ) : (
          <form action={createClass} className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label htmlFor="courseId" className="admin-label">Course</label>
              <select id="courseId" name="courseId" required className="admin-input">
                {courseList.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="runCode" className="admin-label">Course Run ID (blank = generate)</label>
              <input id="runCode" name="runCode" placeholder="C123456" className="admin-input font-mono" />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="title" className="admin-label">Class name (optional)</label>
              <input id="title" name="title" placeholder="e.g. AI Security Analyst — Jan 2027 intake" className="admin-input" />
            </div>
            <div>
              <label htmlFor="mode" className="admin-label">Mode</label>
              <select id="mode" name="mode" className="admin-input">
                <option value="online">Live online</option>
                <option value="physical">In person</option>
              </select>
            </div>
            <div>
              <label htmlFor="startDate" className="admin-label">Start date</label>
              <input id="startDate" name="startDate" type="date" className="admin-input" />
            </div>
            <div>
              <label htmlFor="endDate" className="admin-label">End date</label>
              <input id="endDate" name="endDate" type="date" className="admin-input" />
            </div>
            <div>
              <label htmlFor="schedule" className="admin-label">Schedule</label>
              <input id="schedule" name="schedule" defaultValue="Mon, Wed, Fri · 7–10 PM SGT" className="admin-input" />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button className="admin-btn">Create class</button>
            </div>
          </form>
        )}
      </details>

      <div className="glass rounded-xl overflow-x-auto">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Class</th>
              <th>Status</th>
              <th>Course Run ID</th>
              <th>Dates</th>
              <th>Students</th>
              <th>Teachers</th>
              <th>Waiting approval</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map(({ c, courseTitle }) => {
              const n = byClass.get(c.id);
              return (
                <tr key={c.id}>
                  <td className="max-w-[26rem] truncate">
                    <Link href={`/admin/classes/${c.id}`} className="font-semibold hover:text-(--color-cyan)">{c.title ?? courseTitle}</Link>
                    {c.title && <div className="text-xs text-(--color-muted) truncate">{courseTitle}</div>}
                  </td>
                  <td><ClassStatus status={c.status} /></td>
                  <td className="font-mono">{c.runCode}</td>
                  <td>{dateRange(c.startDate, c.endDate) || "—"}</td>
                  <td>{n?.students ?? 0}</td>
                  <td>{n?.teachers ?? 0}</td>
                  <td>{n?.pending ? <span className="status-text status-warn">{n.pending} waiting</span> : "—"}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <Link href={`/admin/classes/${c.id}`} className="admin-btn-ghost">Manage</Link>
                      <Link href={`/lms/classes/${c.id}`} className="admin-btn-ghost">Class page</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr><td colSpan={8} className="text-center text-(--color-muted) py-8">No classes yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
