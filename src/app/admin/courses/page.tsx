import Link from "next/link";
import { db } from "@/db";
import { courses, courseModules, courseLessons } from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { CoursesBrowser, type CourseCardRow } from "@/components/admin/CoursesBrowser";
import { requireStaff } from "@/lib/admin-role";

async function deleteCourse(id: number) {
  "use server";
  await requireStaff(["developer", "admin"]);
  if (!id) return;
  // course_modules cascade-delete via FK.
  await db.delete(courses).where(eq(courses.id, id));
  revalidatePath("/admin/courses");
  revalidatePath("/courses");
  revalidatePath("/sitemap.xml");
}

/** Leading number of a free-text field such as "10 sessions (9 teaching + 1 assessment)" or "30 hours". */
function leadingNumber(s: string | null): number {
  const m = s ? /^\s*(\d+(?:\.\d+)?)/.exec(s) : null;
  return m ? Number(m[1]) : 0;
}

export default async function CoursesList() {
  await requireStaff(["developer", "admin"]);
  const list = await db
    .select()
    .from(courses)
    .orderBy(asc(courses.sortOrder), desc(courses.updatedAt));

  const modules = await db
    .select({ courseId: courseModules.courseId, sessions: courseModules.sessions, duration: courseModules.duration })
    .from(courseModules);
  const lessonCounts = await db
    .select({ courseId: courseLessons.courseId, count: sql<number>`count(*)::int` })
    .from(courseLessons)
    .groupBy(courseLessons.courseId);
  const lessonsByCourse = new Map(lessonCounts.map((c) => [c.courseId, c.count]));

  const stats = new Map<number, { modules: number; sessions: number; hours: number }>();
  for (const m of modules) {
    const s = stats.get(m.courseId) ?? { modules: 0, sessions: 0, hours: 0 };
    s.modules += 1;
    s.sessions += leadingNumber(m.sessions);
    s.hours += leadingNumber(m.duration);
    stats.set(m.courseId, s);
  }

  const rows: CourseCardRow[] = list.map((c) => {
    const s = stats.get(c.id);
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      courseCode: c.courseCode,
      status: c.status,
      modules: s?.modules ?? 0,
      lessons: lessonsByCourse.get(c.id) ?? 0,
      sessions: s?.sessions ?? 0,
      hours: s?.hours ?? 0,
      price: c.priceInclGst || c.priceExclGst,
      updated: c.updatedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }),
    };
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-3xl font-bold">Courses</h1>
        <Link href="/admin/courses/new" className="admin-btn">
          + New Course
        </Link>
      </div>

      <p className="text-sm text-(--color-muted) mb-6">
        Add and manage courses — title, certificate, fees, funding schemes, and modules (each with
        its own details, sessions, and duration). Published courses appear at{" "}
        <span className="font-mono">/courses</span>.
      </p>

      <CoursesBrowser rows={rows} onDelete={deleteCourse} />
    </div>
  );
}
