/**
 * Course content from the registered course proposals (src/lib/course-proposals.ts).
 *
 * `ensureCourseContent()` runs at every server boot and only ever adds:
 * a missing course (as a draft), modules for a course that has none, and
 * lessons for a course that has none. Recorded course identifiers are
 * backfilled once where needed.
 * `alignCourseWithProposal()` is the explicit admin action that replaces a
 * course's modules and lessons with the proposal's.
 */
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, courseLessons, courseModules, courses } from "@/db/schema";
import { COURSE_PROPOSALS, moduleTitle, proposalFor, proposalLessons, type CourseProposal, type ProposalModule } from "@/lib/course-proposals";
import { AI_GOVERNANCE_COURSE_CODE, AI_GOVERNANCE_GOBUSINESS_APPLICATION_REF, AI_GOVERNANCE_SLUG } from "@/lib/ai-governance-intake";

const SEEDED_KEY = "lms:course_content_seeded";

/** "Module 2: Securing AI Systems" → "securing ai systems". */
const bare = (t: string) => t.replace(/^Module\s+\w+(\s*\([^)]*\))?\s*:\s*/i, "").trim().toLowerCase();

function moduleRow(courseId: number, i: number, m: ProposalModule) {
  const n = m.teachingSessions + m.assessmentSessions;
  const hours = m.teachingSessions * m.sessionHours + m.assessmentSessions * (m.assessmentHours ?? m.sessionHours);
  return {
    courseId,
    title: moduleTitle(i, m),
    details: m.learningObjective || null,
    sessions: `${n} sessions (${m.teachingSessions} teaching + ${m.assessmentSessions} assessment)`,
    duration: `${hours} hours`,
    sortOrder: i,
  };
}

type StoredModule = typeof courseModules.$inferSelect;

/** The session plan of a stored module: its own text first, then the proposal, then 9 + 1 of 3 hours. */
function planFor(mod: StoredModule, proposal?: CourseProposal): ProposalModule {
  const match = proposal?.modules.find((p) => bare(p.title) === bare(mod.title));
  const parsed = /(\d+)\s*teaching\s*\+\s*(\d+)\s*assessment/i.exec(mod.sessions ?? "");
  const teachingSessions = parsed ? Number(parsed[1]) : (match?.teachingSessions ?? 9);
  const assessmentSessions = parsed ? Number(parsed[2]) : (match?.assessmentSessions ?? 1);
  const total = Number(/(\d+)\s*hours?/i.exec(mod.duration ?? "")?.[1]) || 0;
  const count = teachingSessions + assessmentSessions;
  return {
    title: mod.title,
    learningObjective: match?.learningObjective ?? "",
    teachingSessions,
    assessmentSessions,
    sessionHours: match?.sessionHours ?? (total && count ? Math.max(1, Math.round(total / count)) : 3),
    assessmentHours: match?.assessmentHours,
  };
}

/** Write the lessons of every module of a course (the course must have none). */
async function writeLessons(courseId: number, proposal?: CourseProposal): Promise<number> {
  const mods = await db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
  const rows = mods.flatMap((mod) => proposalLessons(planFor(mod, proposal)).map((l) => ({ ...l, courseId, moduleId: mod.id })));
  if (rows.length === 0) return 0;
  await db.insert(courseLessons).values(rows.map((r, i) => ({ ...r, sortOrder: i + 1 })));
  return rows.length;
}

async function seededIds(): Promise<number[]> {
  const res = await db.execute(sql`SELECT value FROM settings WHERE key = ${SEEDED_KEY}`);
  const v = (res.rows[0] as { value?: unknown } | undefined)?.value;
  return Array.isArray(v) ? v.map(Number) : [];
}

export async function ensureCourseContent(): Promise<string[]> {
  const ran: string[] = [];

  // 1. Every proposal has a course (new ones stay drafts) with modules.
  for (const p of COURSE_PROPOSALS) {
    let [course] = await db.select().from(courses).where(eq(courses.slug, p.slug)).limit(1);
    if (!course) {
      [course] = await db
        .insert(courses)
        .values({ slug: p.slug, title: p.title, certificate: p.qualification || p.title, summary: p.description || null, status: "draft" })
        .returning();
      ran.push(`course created as draft: ${p.slug}`);
    }
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(courseModules).where(eq(courseModules.courseId, course.id));
    if (n === 0) {
      await db.insert(courseModules).values(p.modules.map((m, i) => moduleRow(course.id, i, m)));
      ran.push(`modules added: ${p.slug}`);
    }
  }

  const identifiersKey = `course-identifiers:${AI_GOVERNANCE_SLUG}:2026-12`;
  await db.execute(sql`
    WITH backfilled AS (
      UPDATE courses
      SET course_code = CASE
            WHEN NULLIF(BTRIM(course_code), '') IS NULL OR course_code = ${AI_GOVERNANCE_GOBUSINESS_APPLICATION_REF}
              THEN ${AI_GOVERNANCE_COURSE_CODE}
            ELSE course_code
          END,
          gobusiness_application_ref = COALESCE(NULLIF(BTRIM(gobusiness_application_ref), ''), ${AI_GOVERNANCE_GOBUSINESS_APPLICATION_REF}),
          updated_at = now()
      WHERE slug = ${AI_GOVERNANCE_SLUG}
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ${identifiersKey})
      RETURNING id
    )
    INSERT INTO settings (key, value)
    SELECT ${identifiersKey}, 'true'::jsonb FROM backfilled
    ON CONFLICT (key) DO NOTHING
  `);

  // 2. Every course with modules gets its lessons once. A course is seeded a
  // single time, so lessons a Developer deletes afterwards stay deleted.
  const done = await seededIds();
  const all = await db.select({ id: courses.id, slug: courses.slug }).from(courses);
  for (const c of all) {
    if (done.includes(c.id)) continue;
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(courseLessons).where(eq(courseLessons.courseId, c.id));
    if (n === 0) {
      const added = await writeLessons(c.id, proposalFor(c.slug));
      if (added) ran.push(`${added} lessons added: ${c.slug}`);
      else continue; // no modules yet: try again at the next boot
    }
    done.push(c.id);
  }
  await db.execute(sql`
    INSERT INTO settings (key, value, updated_at) VALUES (${SEEDED_KEY}, ${JSON.stringify(done)}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
  `);
  return ran;
}

/** How a course's stored modules differ from its proposal (null when there is no proposal). */
export async function proposalDiff(courseId: number, slug: string) {
  const proposal = proposalFor(slug);
  if (!proposal) return null;
  const mods = await db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
  const same = mods.length === proposal.modules.length && mods.every((m, i) => bare(m.title) === bare(proposal.modules[i].title));
  return { proposal, same, stored: mods.map((m) => m.title) };
}

/**
 * Replace a course's modules and lessons with the proposal's. Refused once the
 * course has a class, because certificates and attendance refer to its modules.
 */
export async function alignCourseWithProposal(courseId: number, slug: string): Promise<"ok" | "no-proposal" | "has-classes"> {
  const proposal = proposalFor(slug);
  if (!proposal) return "no-proposal";
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(classes).where(eq(classes.courseId, courseId));
  if (n > 0) return "has-classes";
  await db.transaction(async (tx) => {
    await tx.delete(courseLessons).where(eq(courseLessons.courseId, courseId));
    await tx.delete(courseModules).where(eq(courseModules.courseId, courseId));
    await tx.insert(courseModules).values(proposal.modules.map((m, i) => moduleRow(courseId, i, m)));
  });
  await writeLessons(courseId, proposal);
  return "ok";
}
