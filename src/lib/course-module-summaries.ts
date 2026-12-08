import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { courseLessons, courseMaterials, courseModules, exams } from "@/db/schema";

/** One module of a course with what a Developer has built for it. Plain data: safe to pass to a client component. */
export type ModuleSummary = {
  id: number;
  courseId: number;
  /** Position within the course, from 1: the `?module=N` of the module pages. */
  n: number;
  title: string;
  kind: string | null;
  sessions: number;
  hours: number;
  lessons: number;
  materials: number;
  exams: number;
};

/** Leading number of a free-text field such as "10 sessions (9 teaching + 1 assessment)" or "30 hours". */
export function leadingNumber(s: string | null): number {
  const m = s ? /^\s*(\d+(?:\.\d+)?)/.exec(s) : null;
  return m ? Number(m[1]) : 0;
}

async function countByModule(table: typeof courseLessons | typeof courseMaterials | typeof exams) {
  const rows = await db
    .select({ moduleId: table.moduleId, count: sql<number>`count(*)::int` })
    .from(table)
    .groupBy(table.moduleId);
  return new Map(rows.map((r) => [r.moduleId, r.count]));
}

/** Modules in course order, of one course or of every course. */
export async function moduleSummaries(courseId?: number): Promise<ModuleSummary[]> {
  const base = db.select().from(courseModules);
  const [mods, lessons, materials, examCounts] = await Promise.all([
    (courseId ? base.where(eq(courseModules.courseId, courseId)) : base).orderBy(
      asc(courseModules.courseId),
      asc(courseModules.sortOrder),
      asc(courseModules.id),
    ),
    countByModule(courseLessons),
    countByModule(courseMaterials),
    countByModule(exams),
  ]);
  const position = new Map<number, number>();
  return mods.map((m) => {
    const n = (position.get(m.courseId) ?? 0) + 1;
    position.set(m.courseId, n);
    return {
      id: m.id,
      courseId: m.courseId,
      n,
      title: m.title,
      kind: m.kind,
      sessions: leadingNumber(m.sessions),
      hours: leadingNumber(m.duration),
      lessons: lessons.get(m.id) ?? 0,
      materials: materials.get(m.id) ?? 0,
      exams: examCounts.get(m.id) ?? 0,
    };
  });
}
