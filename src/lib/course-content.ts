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
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, classes, courseLessons, courseModules, courses } from "@/db/schema";
import { COURSE_PROPOSALS, moduleTitle, proposalFor, proposalLessons, type CourseProposal, type ProposalModule } from "@/lib/course-proposals";
import { bareModuleTitle, lessonSlots, splitSessions, topicsFor } from "@/lib/course-topics";
import { AI_GOVERNANCE_COURSE_CODE, AI_GOVERNANCE_GOBUSINESS_APPLICATION_REF, AI_GOVERNANCE_SLUG } from "@/lib/ai-governance-intake";

const SEEDED_KEY = "lms:course_content_seeded";
// v2: also the modules whose titles are not the proposal's (TOPICS_BY_MODULE_TITLE).
const TOPICS_KEY = "lms:lessons_by_topic:v2";
const ASSESSMENT_KEY = "lms:assessment_lessons_removed";

const bare = bareModuleTitle;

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
  const rows = mods.flatMap((mod) =>
    proposalLessons(planFor(mod, proposal), topicsFor(proposal, mod.title)).map((l) => ({ ...l, courseId, moduleId: mod.id })),
  );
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

  ran.push(...(await lessonsByTopic()));
  ran.push(...(await assessmentLessonsToExams()));
  return ran;
}

/**
 * Once: turn the "Session N" lessons seeded before topics existed into the
 * module's topics (course-topics.ts). Only a module whose lessons are still
 * the untouched seed is changed; its timetabled sessions move to the topic
 * they fall in, so progress, attendance and certificates are unaffected.
 */
async function lessonsByTopic(): Promise<string[]> {
  const res = await db.execute(sql`SELECT 1 FROM settings WHERE key = ${TOPICS_KEY}`);
  if (res.rows.length) return [];
  const ran: string[] = [];
  const all = await db.select({ id: courses.id, slug: courses.slug }).from(courses);
  for (const c of all) {
    const proposal = proposalFor(c.slug);
    const mods = await db.select().from(courseModules).where(eq(courseModules.courseId, c.id));
    for (const mod of mods) {
      const topics = topicsFor(proposal, mod.title);
      if (!topics) continue;
      const lessons = await db.select().from(courseLessons).where(eq(courseLessons.moduleId, mod.id)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
      const seeded = (l: (typeof lessons)[number]) =>
        !l.videoUrl && (l.body === null || l.body.startsWith("Learning objective:") || l.body.startsWith("Assessment for this module."));
      const sessions = lessons.filter((l) => /^Session \d+$/.test(l.title));
      if (sessions.length === 0 || !lessons.every((l) => seeded(l) && (sessions.includes(l) || l.title === "Module assessment"))) continue;
      const counts = splitSessions(sessions.length, topics.length);
      const short = mod.title.replace(/^(Module\s+\w+).*$/i, "$1");
      await db.transaction(async (tx) => {
        let k = 0;
        for (const [i, title] of topics.entries()) {
          const group = sessions.slice(k, k + counts[i]);
          k += counts[i];
          if (group.length === 0) continue;
          const [topic] = await tx
            .insert(courseLessons)
            .values({ courseId: c.id, moduleId: mod.id, title, durationMinutes: group.reduce((a, l) => a + (l.durationMinutes ?? 0), 0) || null, sortOrder: group[0].sortOrder })
            .returning({ id: courseLessons.id });
          for (const [j, l] of group.entries()) {
            await tx
              .update(classSessions)
              .set({ lessonId: topic.id, title: `${short} · ${title}${group.length > 1 ? ` (${j + 1} of ${group.length})` : ""}`.slice(0, 255) })
              .where(eq(classSessions.lessonId, l.id));
          }
        }
        await tx.delete(courseLessons).where(inArray(courseLessons.id, sessions.map((l) => l.id)));
      });
      ran.push(`lessons by topic: ${c.slug} ${short}`);
    }
  }
  await db.execute(sql`INSERT INTO settings (key, value, updated_at) VALUES (${TOPICS_KEY}, 'true'::jsonb, now()) ON CONFLICT (key) DO NOTHING`);
  return ran;
}

/** The "Module assessment" lessons seeded before exams replaced them, untouched by a Developer. */
const SEEDED_ASSESSMENT = sql`${courseLessons.title} = 'Module assessment' AND ${courseLessons.videoUrl} IS NULL
  AND (${courseLessons.body} IS NULL OR ${courseLessons.body} LIKE 'Assessment for this module.%')
  AND ${courseLessons.quiz} = '[]'::jsonb`;

/**
 * Once: remove the seeded "Module assessment" lessons; the module's exam is the
 * assessment. Their timetabled sessions keep their module (class_sessions.module_id)
 * and are renamed "… · Exam". Timetables made before sessions carried a lesson
 * are first pinned to the lessons they were generated from, so removing a
 * lesson does not move any session to another module.
 */
async function assessmentLessonsToExams(): Promise<string[]> {
  const res = await db.execute(sql`SELECT 1 FROM settings WHERE key = ${ASSESSMENT_KEY}`);
  if (res.rows.length) return [];
  const gone = await db.select({ id: courseLessons.id, courseId: courseLessons.courseId }).from(courseLessons).where(SEEDED_ASSESSMENT);
  let pinned = 0;
  if (gone.length) {
    const courseIds = [...new Set(gone.map((l) => l.courseId))];
    const list = await db.select().from(classes).where(inArray(classes.courseId, courseIds));
    for (const cls of list) {
      const sessions = await db
        .select()
        .from(classSessions)
        .where(eq(classSessions.classId, cls.id))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id));
      if (!sessions.some((s) => s.lessonId == null && s.moduleId == null)) continue;
      // The same lesson order progress.ts falls back to.
      const all = await db.select().from(courseLessons).where(eq(courseLessons.courseId, cls.courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
      const own = cls.moduleId != null && all.some((l) => l.moduleId === cls.moduleId) ? cls.moduleId : null;
      const slots = lessonSlots(own ? all.filter((l) => l.moduleId === own) : all);
      for (const [i, s] of sessions.entries()) {
        const slot = slots[i];
        if (s.lessonId != null || s.moduleId != null || !slot) continue;
        await db.update(classSessions).set({ lessonId: slot.id, moduleId: slot.moduleId }).where(eq(classSessions.id, s.id));
        pinned++;
      }
    }
    const ids = gone.map((l) => l.id);
    await db.execute(sql`
      UPDATE class_sessions s
      SET module_id = l.module_id, lesson_id = NULL, title = replace(s.title, 'Module assessment', 'Exam')
      FROM course_lessons l
      WHERE s.lesson_id = l.id AND l.id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    await db.delete(courseLessons).where(and(inArray(courseLessons.id, ids), SEEDED_ASSESSMENT));
  }
  await db.execute(sql`INSERT INTO settings (key, value, updated_at) VALUES (${ASSESSMENT_KEY}, 'true'::jsonb, now()) ON CONFLICT (key) DO NOTHING`);
  return gone.length ? [`assessment lessons removed: ${gone.length} (${pinned} older sessions pinned to their lesson)`] : [];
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
