import Link from "next/link";
import { db } from "@/db";
import { courses, courseLessons } from "@/db/schema";
import { asc, desc, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { CoursesBrowser, type CourseCardRow } from "@/components/admin/CoursesBrowser";
import { requireStaff } from "@/lib/admin-role";
import { moduleSummaries, type ModuleSummary } from "@/lib/course-module-summaries";
import { APP_REVIEW_COURSE_SLUG } from "@/lib/review-login";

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

export default async function CoursesList() {
  await requireStaff(["developer", "admin"]);
  const list = await db
    .select()
    .from(courses)
    .where(ne(courses.slug, APP_REVIEW_COURSE_SLUG))
    .orderBy(asc(courses.sortOrder), desc(courses.updatedAt));

  const modules = await moduleSummaries();
  const lessonCounts = await db
    .select({ courseId: courseLessons.courseId, count: sql<number>`count(*)::int` })
    .from(courseLessons)
    .groupBy(courseLessons.courseId);
  const lessonsByCourse = new Map(lessonCounts.map((c) => [c.courseId, c.count]));

  const modulesByCourse = new Map<number, ModuleSummary[]>();
  for (const m of modules) {
    const list = modulesByCourse.get(m.courseId) ?? [];
    list.push(m);
    modulesByCourse.set(m.courseId, list);
  }

  const rows: CourseCardRow[] = list.map((c) => {
    const mods = modulesByCourse.get(c.id) ?? [];
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      courseCode: c.courseCode,
      status: c.status,
      modules: mods,
      lessons: lessonsByCourse.get(c.id) ?? 0,
      sessions: mods.reduce((t, m) => t + m.sessions, 0),
      hours: mods.reduce((t, m) => t + m.hours, 0),
      price: c.priceInclGst || c.priceExclGst,
      updated: c.updatedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }),
    };
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="page-title">Courses</h1>
        <Link href="/admin/courses/new" className="admin-btn">
          + New Course
        </Link>
      </div>

      <p className="text-sm text-(--color-muted) mb-6">
        Open an Advanced Certificate to see its modules. Each module runs as its own class, with its
        own lessons, courseware and exams. &ldquo;Edit&rdquo; changes the course&rsquo;s title, fees and
        module details. Published courses appear at <span className="font-mono">/courses</span>.
      </p>

      <CoursesBrowser rows={rows} onDelete={deleteCourse} />
    </div>
  );
}
